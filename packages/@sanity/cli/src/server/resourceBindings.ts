import {readdir, readFile} from 'node:fs/promises'
import path from 'node:path'

import {StackReadError} from '@sanity/blueprints/resolve'
import {subdebug} from '@sanity/cli-core'
import {
  RESOURCE_BINDINGS_ENV,
  RESOURCE_BINDINGS_ERROR_ENV,
  type ResourceBinding,
  sanityResourceBindingsPlugin,
} from '@sanity/cli-core/tasks'
import {spinner} from '@sanity/cli-core/ux'
import {type Plugin} from 'vite'

import {getDeployedStack} from '../services/blueprints.js'
import {getCheckoutBlueprint, hasBlueprintConfig} from '../util/checkoutBlueprint.js'

const debug = subdebug('resourceBindings')

const DISCOVERY_SPECIFIERS = ['@sanity/blueprints/discovery', '@sanity/resource-bindings']
const SOURCE_FILE = /\.[cm]?[jt]sx?$/
// Dependencies, build output and static assets never import discovery
const SKIPPED_DIRECTORIES = new Set([
  'build',
  'coverage',
  'dist',
  'node_modules',
  'out',
  'public',
  'static',
])

// A stuck connection fails after 30 seconds; a slow one still has two minutes to finish.
const STACK_READ_TIMEOUT = {headers: 30_000, total: 120_000}

const ERROR_PREFIX =
  "Couldn't load the Blueprint resources that this studio looks up with `resources`."

/**
 * Prepares the resource bindings for a dev server, build or preview and returns the Vite plugin
 * that gives the browser bundle the bindings.
 *
 * The Stack is read up front only inside a Blueprint (a Stack link above `workDir`) and only when
 * the studio's own source imports discovery. The studio workers the command starts (schema
 * extraction, the workbench manifest) then inherit the bindings, or the error, through the
 * environment. Otherwise nothing is read until something imports discovery. Only a config that
 * imports discovery surfaces a failure.
 *
 * Returns no plugin outside a Blueprint (no blueprint file or Stack link), so those studios build
 * exactly as before. A blueprint without a Stack link still gets the plugin, so a discovery import
 * says to deploy instead of failing with discovery's own error.
 *
 * Deploys must not call this: Brett fills in the bindings when the bundle is uploaded.
 *
 * @internal
 */
export async function prepareResourceBindings(
  workDir: string,
  options: {
    /** Show a spinner while the Stack is read. Leave off where another spinner is running. */
    showProgress?: boolean
  } = {},
): Promise<Plugin | undefined> {
  if (!hasBlueprintConfig(workDir)) return undefined

  const link = getCheckoutBlueprint(workDir)
  const resolveBindings = createResourceBindingsResolver(workDir)

  if (!(await usesResourceDiscovery(workDir))) {
    debug('No discovery import in %s, not reading the Stack', workDir)
    return sanityResourceBindingsPlugin({resolveBindings})
  }

  const stackName =
    link && 'stackId' in link ? `Blueprint Stack ${link.stackId}` : 'Blueprint Stack'
  const progress = options.showProgress ? spinner(`Reading ${stackName}`).start() : undefined
  let upFront: Promise<ResourceBinding[]> | undefined = resolveBindings()
  try {
    await upFront
    progress?.succeed(`Read ${stackName}`)
  } catch (error) {
    // The plugin reports the error where discovery is imported
    progress?.stop()
    debug('Resource bindings unavailable: %s', error)
  }

  // The first import reuses this result, so a failed read isn't repeated straight away (a
  // build would wait for a second timeout). Later imports, like a dev server reload, retry.
  return sanityResourceBindingsPlugin({
    resolveBindings: () => {
      const result = upFront ?? resolveBindings()
      upFront = undefined
      return result
    },
  })
}

/**
 * Whether the studio's own source files mention a discovery module. Dependencies, build output,
 * static assets and dot directories are skipped. A mention that isn't an import only costs a Stack read.
 *
 * @internal
 */
export async function usesResourceDiscovery(directory: string): Promise<boolean> {
  const entries = await readdir(directory, {withFileTypes: true}).catch(() => [])
  for (const entry of entries) {
    const entryPath = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      if (entry.name.startsWith('.') || SKIPPED_DIRECTORIES.has(entry.name)) continue
      if (await usesResourceDiscovery(entryPath)) return true
    } else if (entry.isFile() && SOURCE_FILE.test(entry.name)) {
      const source = await readFile(entryPath, 'utf8').catch(() => '')
      if (DISCOVERY_SPECIFIERS.some((specifier) => source.includes(specifier))) return true
    }
  }
  return false
}

/**
 * Returns a function that resolves the resource bindings for `workDir` once per process.
 *
 * A failure is not cached, so a later call retries. Every result is also written to
 * `process.env`, so the studio workers `sanity dev` starts afterwards (schema extraction,
 * the workbench manifest) load the config with the same bindings, or the same error.
 *
 * @internal
 */
export function createResourceBindingsResolver(
  workDir: string,
  read: (workDir: string) => Promise<ResourceBinding[]> = readResourceBindings,
): () => Promise<ResourceBinding[]> {
  let resolved: Promise<ResourceBinding[]> | undefined

  return () => {
    resolved ??= read(workDir).then(
      (bindings) => {
        process.env[RESOURCE_BINDINGS_ENV] = JSON.stringify(bindings)
        delete process.env[RESOURCE_BINDINGS_ERROR_ENV]
        return bindings
      },
      (error: unknown) => {
        resolved = undefined
        process.env[RESOURCE_BINDINGS_ERROR_ENV] =
          error instanceof Error ? error.message : String(error)
        delete process.env[RESOURCE_BINDINGS_ENV]
        throw error
      },
    )
    return resolved
  }
}

/**
 * Reads every deployed resource of the Stack linked to `workDir` that has an external ID.
 *
 * @internal
 */
export async function readResourceBindings(workDir: string): Promise<ResourceBinding[]> {
  const link = getCheckoutBlueprint(workDir)
  if (!link) {
    throw new Error(
      `${ERROR_PREFIX}\nNo Stack is linked to ${workDir}.\n` +
        'Run `sanity blueprints deploy` to create and deploy one, or `sanity blueprints config --edit` to link an existing Stack.',
    )
  }
  if ('incompleteLink' in link) {
    throw new Error(
      `${ERROR_PREFIX}\nThe Stack link in .sanity/blueprint.config.json has no Stack, project or organization ID.\n` +
        'Run `sanity blueprints config --edit` to fix it.',
    )
  }

  const {scopeId, scopeType, stackId} = link
  let resources: {externalId?: string | null; name: string; type: string}[]
  try {
    ;({resources} = await getDeployedStack({
      scopeId,
      scopeType,
      stackId,
      timeout: STACK_READ_TIMEOUT,
    }))
  } catch (cause) {
    throw new Error(`${ERROR_PREFIX}\n${stackReadMessage(stackId, cause)}`, {cause})
  }

  const bindings = resources.flatMap(({externalId, name, type}) =>
    externalId ? [{id: externalId, name, type}] : [],
  )
  if (bindings.length === 0) {
    throw new Error(
      `${ERROR_PREFIX}\nStack ${stackId} hasn't been deployed yet, so its resources have no IDs.\n` +
        'Run `sanity blueprints deploy`, then try again.',
    )
  }
  return bindings
}

function stackReadMessage(stackId: string, cause: unknown): string {
  if (cause instanceof StackReadError) {
    if (cause.status === 401) {
      return `Your login wasn't accepted when reading Stack ${stackId}. Run \`sanity login\` again, or check SANITY_AUTH_TOKEN.`
    }
    if (cause.status === 403) {
      return `You don't have access to Stack ${stackId}. Ask a project or organization admin for access.`
    }
    if (cause.status === 404) {
      return `Stack ${stackId} wasn't found. Check the link with \`sanity blueprints config --edit\`.`
    }
    return `Stack ${stackId} couldn't be read (${cause.status}). Check your connection and try again.`
  }
  if (isTimeout(cause)) {
    return `Stack ${stackId} couldn't be read (timed out). Check your connection and try again.`
  }
  return cause instanceof Error ? cause.message : String(cause)
}

function isTimeout(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  return error.name === 'TimeoutError' || isTimeout(error.cause)
}
