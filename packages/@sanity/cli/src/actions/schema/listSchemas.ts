import {styleText} from 'node:util'

import {type StoredWorkspaceSchema} from '@sanity/cli-build/_internal/manifest'
import {type Output, studioWorkerTask} from '@sanity/cli-core'
import {logSymbols} from '@sanity/cli-core/ux'
import {type Workspace} from 'sanity'

import {getSchemas} from '../../services/schemas.js'
import {Table} from '../../util/responsiveTable.js'
import {isDefined} from './schemaTypeHelpers.js'
import {type UniqWorkspaceWorkerData} from './types.js'
import {getDatasetsOutString} from './utils/schemaStoreOutStrings.js'
import {SCHEMA_PERMISSION_HELP_TEXT} from './utils/schemaStoreValidation.js'

interface ListedSchema {
  dataset: string
  projectId: string
  schema: StoredWorkspaceSchema
}

interface ListSchemasOptions {
  configPath: string
  json: boolean
  output: Output
  workDir: string

  id?: string
}

class DatasetError extends Error {
  public dataset: string
  public projectId: string
  constructor(args: {dataset: string; options?: ErrorOptions; projectId: string}) {
    super((args.options?.cause as {message?: string})?.message, args.options)
    this.projectId = args.projectId
    this.dataset = args.dataset
    this.name = 'DatasetError'
  }
}

export async function listSchemas(options: ListSchemasOptions): Promise<void> {
  const {configPath, id, json, output, workDir} = options

  const projectDatasets = await studioWorkerTask<(Workspace & {key: string})[]>(
    new URL('uniqueWorkspaces.worker.js', import.meta.url),
    {
      name: 'uniqueWorkspaces',
      studioRootPath: workDir,
      workerData: {configPath} satisfies UniqWorkspaceWorkerData,
    },
  )

  const schemas = await getDatasetSchemas(projectDatasets, id)
  const parsedSchemas = parseSchemas(schemas, output, json)

  if (parsedSchemas.length === 0) {
    const datasetString = getDatasetsOutString(projectDatasets.map((dataset) => dataset.dataset))

    throw new Error(
      id
        ? `Schema for id "${id}" not found in ${datasetString}`
        : `No schemas found in ${datasetString}`,
    )
  }

  if (json) {
    output.logJson(id ? parsedSchemas[0].schema : parsedSchemas.map(({schema}) => schema))
  } else {
    printSchemas({output, schemas: parsedSchemas})
  }
}

async function getDatasetSchemas(projectDatasets: Workspace[], id?: string) {
  return Promise.allSettled(
    projectDatasets.map(async ({dataset, projectId}) => {
      try {
        const schemas = await getSchemas(dataset, projectId, id)
        return schemas?.map((schema) => ({dataset, projectId, schema}))
      } catch (error) {
        throw new DatasetError({dataset, options: {cause: error}, projectId})
      }
    }),
  )
}

function parseSchemas(
  schemas: PromiseSettledResult<ListedSchema[] | undefined>[],
  output: Output,
  json: boolean,
) {
  return schemas
    .map((schema) => {
      if (schema.status === 'fulfilled') return schema.value

      const error = schema.reason
      const logDiagnostic = json ? output.logDiagnostic.bind(output) : output.log.bind(output)

      if (error instanceof DatasetError) {
        if (
          'cause' in error &&
          error.cause &&
          typeof error.cause === 'object' &&
          'statusCode' in error.cause &&
          error.cause.statusCode === 401
        ) {
          logDiagnostic(
            styleText(
              'yellow',
              `${logSymbols.warning} ↳ No permissions to read schema from "${error.dataset}". ${
                SCHEMA_PERMISSION_HELP_TEXT
              }:\n  ${styleText('red', `${error.message}`)}`,
            ),
          )
          return []
        }

        logDiagnostic(
          styleText('red', `↳ Failed to fetch schema from "${error.dataset}":\n  ${error.message}`),
        )
        return []
      } else {
        //hubris inc: given the try-catch wrapping all the full promise "this should never happen"
        throw error
      }
    })
    .filter((schema) => isDefined(schema))
    .flat()
}

function printSchemas({output, schemas}: {output: Output; schemas: ListedSchema[]}) {
  const rows = schemas
    .toSorted((a, b) => -(a.schema._createdAt || '').localeCompare(b.schema._createdAt || ''))
    .map(({dataset, projectId, schema: {_createdAt: createdAt, _id: id, workspace}}) => ({
      CreatedAt: createdAt,
      Dataset: dataset,
      Id: id,
      ProjectId: projectId,
      Workspace: workspace.name,
    }))

  const table = new Table({
    columns: [
      {alignment: 'left', name: 'Id'},
      {alignment: 'left', name: 'Workspace'},
      {alignment: 'left', name: 'Dataset'},
      {alignment: 'left', name: 'ProjectId'},
      {alignment: 'left', name: 'CreatedAt'},
    ],
  })

  table.addRows(rows)
  output.log(table.render())
}
