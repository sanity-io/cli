import {isMainThread, type MessagePort} from 'node:worker_threads'

import {findStudioConfigPath, getCliConfig} from '@sanity/cli-core/config'
import {subdebug} from '@sanity/cli-core/debug'
import {type StudioCliTooling} from '@sanity/cli-core/package-manager'
import {studioWorkerTask} from '@sanity/cli-core/tasks'
import {type CliConfig} from '@sanity/cli-core/types'

import {isSchemaError} from '../../util/isSchemaError.js'
import {loadOptionalCliConfig} from '../../util/loadOptionalCliConfig.js'
import {extractFromSanitySchema} from './extractFromSanitySchema.js'
import {resolveGraphQLApis, type Workspace} from './resolveGraphQLApisFromWorkspaces.js'
import {SchemaError} from './SchemaError.js'
import {type ExtractedGraphQLAPI, type GraphQLAPIConfig, type GraphQLWorkerResult} from './types.js'

// ---------------------------------------------------------------------------
// Main-thread orchestrator
// ---------------------------------------------------------------------------

export async function extractGraphQLAPIs(
  workDir: string,
  options: {nonNullDocumentFieldsFlag?: boolean; withUnionCache?: boolean},
): Promise<ExtractedGraphQLAPI[]> {
  if (!isMainThread) {
    throw new Error('extractGraphQLAPIs() must be called from the main thread')
  }

  const [cliConfig, configPath] = await Promise.all([
    loadOptionalCliConfig(() => getCliConfig(workDir)),
    findStudioConfigPath(workDir),
  ])

  const result = await studioWorkerTask<GraphQLWorkerResult>(
    new URL('extractGraphQLAPIs.worker.js', import.meta.url),
    {
      name: 'extractGraphQLAPIs',
      studioRootPath: workDir,
      workerData: {
        cliConfig: extractGraphQLConfig(cliConfig),
        configPath,
        nonNullDocumentFieldsFlag: options.nonNullDocumentFieldsFlag,
        withUnionCache: options.withUnionCache,
        workDir,
      },
    },
  )

  if (result.configErrors?.length) {
    throw new SchemaError(result.configErrors)
  }

  return result.apis
}

function extractGraphQLConfig(config: CliConfig) {
  return {
    graphql: config.graphql,
  }
}

// ---------------------------------------------------------------------------
// Worker logic (runs inside the worker thread)
// ---------------------------------------------------------------------------

export interface ExtractWorkerData {
  configPath: string
  workDir: string

  cliConfig?: {graphql?: GraphQLAPIConfig[]}
  nonNullDocumentFieldsFlag?: boolean
  withUnionCache?: boolean
}

export interface ExtractWorkerDeps {
  getStudioWorkspaces: (configPath: string) => Promise<unknown[]>
  loadStudioCliTooling: (workDir: string) => Promise<Pick<StudioCliTooling, 'compileSchema'>>
  resolveLocalPackage: <T>(name: string, workDir: string) => Promise<T>
}

const debug = subdebug('graphql:extractGraphQLAPIs:worker')

export async function extractGraphQLAPIsWorker(
  port: MessagePort,
  data: ExtractWorkerData,
  deps: ExtractWorkerDeps,
): Promise<void> {
  const {cliConfig, configPath, nonNullDocumentFieldsFlag, withUnionCache, workDir} = data

  // Load workspaces — this loads sanity.config.ts through Vite, caching `sanity` in the process
  let workspaces: Workspace[]
  try {
    workspaces = (await deps.getStudioWorkspaces(configPath)) as Workspace[]
  } catch (err) {
    if (isSchemaError(err)) {
      const validation = err.schema._validation ?? []
      const configErrors = validation
        .map((g) => ({...g, problems: g.problems.filter((p) => p.severity === 'error')}))
        .filter((g) => g.problems.length > 0)

      // Only treat error-severity problems as schema errors. If the validation
      // only contains warnings, re-throw the original error so it isn't silently
      // swallowed — warnings alone should not block deployment.
      if (configErrors.length === 0) {
        throw err
      }

      port.postMessage({apis: [], configErrors} satisfies GraphQLWorkerResult)
      return
    }
    throw err
  }

  // Resolve which GraphQL APIs to deploy from workspace + CLI config
  const resolvedApis = resolveGraphQLApis({cliConfig, workspaces})

  const [{compileSchema}, {RELEASE_DOCUMENT_TYPE: releaseDocumentType}] = await Promise.all([
    deps.loadStudioCliTooling(workDir),
    deps.resolveLocalPackage<{RELEASE_DOCUMENT_TYPE?: string}>('sanity', workDir),
  ])

  // Build default schema to identify built-in types that should be filtered out
  const defaultSchema = compileSchema({name: 'default', types: []})
  const defaultTypes = defaultSchema.getTypeNames()

  // For each API: create compiled schema, extract GraphQL spec, catch SchemaError
  const results: ExtractedGraphQLAPI[] = []

  for (const api of resolvedApis) {
    const apiBase: Omit<ExtractedGraphQLAPI, 'extracted' | 'extractionError' | 'schemaErrors'> = {
      dataset: api.dataset,
      filterSuffix: api.filterSuffix,
      generation: api.generation,
      id: api.id,
      nonNullDocumentFields: api.nonNullDocumentFields,
      playground: api.playground,
      projectId: api.projectId,
      tag: api.tag,
    }

    try {
      const excludedTypes = new Set(defaultTypes)
      if (
        releaseDocumentType &&
        api.schemaTypes.some((type) => type.name === releaseDocumentType)
      ) {
        // Studio's release records and their metadata are managed by Content Releases.
        excludedTypes.add(releaseDocumentType)
        excludedTypes.add('sanity.releaseMetadata')
      }

      const schema = compileSchema({
        name: 'default',
        types: api.schemaTypes.filter((type) => !excludedTypes.has(type.name)),
      })

      const extracted = extractFromSanitySchema(schema, {
        nonNullDocumentFields:
          nonNullDocumentFieldsFlag === undefined
            ? api.nonNullDocumentFields
            : nonNullDocumentFieldsFlag,
        withUnionCache,
      })

      results.push({...apiBase, extracted})
    } catch (err) {
      if (err instanceof SchemaError) {
        results.push({...apiBase, schemaErrors: err.problemGroups})
      } else if (isSchemaError(err)) {
        // Sanity's internal schema error from createSchema() — different class from our
        // SchemaError, but carries structured validation data on err.schema._validation.
        // This is low-probability since getStudioWorkspaces() above already validated,
        // but createSchema() on filtered types could still surface issues.
        const validation = err.schema._validation ?? []
        const errorGroups = validation
          .map((g) => ({...g, problems: g.problems.filter((p) => p.severity === 'error')}))
          .filter((g) => g.problems.length > 0)
        if (errorGroups.length > 0) {
          results.push({...apiBase, schemaErrors: errorGroups})
        } else {
          // Warning-only or empty _validation — fall through to generic error with the
          // message, matching the global path which re-throws warning-only errors.
          results.push({
            ...apiBase,
            extractionError: err instanceof Error ? err.message : String(err),
          })
        }
      } else {
        debug(
          'Schema extraction failed for %s/%s: %O',
          apiBase.dataset,
          apiBase.tag ?? 'default',
          err,
        )
        results.push({
          ...apiBase,
          extractionError: err instanceof Error ? err.message : String(err),
        })
      }
    }
  }

  port.postMessage({apis: results} satisfies GraphQLWorkerResult)
}
