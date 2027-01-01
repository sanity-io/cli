import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'

import {StackReadError} from '@sanity/blueprints/resolve'
import {subdebug, tryFindStudioConfigPath} from '@sanity/cli-core'
import {
  DISCOVERY_SPECIFIERS,
  RESOURCE_BINDINGS_ENV,
  RESOURCE_BINDINGS_ERROR_ENV,
  type ResourceBinding,
  sanityResourceBindingsPlugin,
} from '@sanity/cli-core/tasks'
import {spinner} from '@sanity/cli-core/ux'
import {parseAst, type Plugin} from 'vite'

import {getDeployedStack} from '../services/blueprints.js'
import {type CheckoutStack, inspectCheckoutBlueprint} from '../util/checkoutBlueprint.js'
import {describeStackLinkProblem} from '../util/stackLinkError.js'

const debug = subdebug('resourceBindings')

const CONFIG_LANGUAGES: Record<string, 'js' | 'jsx' | 'ts' | 'tsx'> = {
  '.js': 'js',
  '.jsx': 'jsx',
  '.ts': 'ts',
  '.tsx': 'tsx',
}
// A stuck connection fails after 30 seconds; a slow one still has two minutes to finish.
const STACK_READ_TIMEOUT = {headers: 30_000, total: 120_000}

const ERROR_PREFIX =
  "Couldn't load the Blueprint resources that this studio looks up with `resources`."
const OUTSIDE_CONFIG_MESSAGE =
  `${ERROR_PREFIX}\nThis studio imports \`@sanity/blueprints/discovery\` outside \`sanity.config.*\`. ` +
  'Import it in `sanity.config.*` too.'

/**
 * Prepares the resource bindings for a dev server, build or preview in Blueprints mode and returns
 * the Vite plugin that gives the browser bundle the bindings.
 *
 * The Stack is read up front only when the studio's `sanity.config.*` imports discovery. The studio
 * workers the command starts (schema extraction, the workbench manifest) then inherit the bindings,
 * or the error, through the environment. Otherwise nothing is read until something imports
 * discovery, and a worker that imports it first is told to import discovery in `sanity.config.*`.
 * Only a config that imports discovery surfaces a failure. A blueprint without a Stack
 * link still gets the plugin, so a discovery import says to deploy instead of failing with
 * discovery's own error.
 *
 * Deploys must not call this: Brett fills in the bindings when the bundle is uploaded.
 *
 * @internal
 */
export async function prepareResourceBindings(
  workDir: string,
  options: {
    /** Find the Stack link beside the Blueprint that declares the Studio. */
    blueprintDirectory?: string
    onStackResolved?: (stack: CheckoutStack) => void
    /** Show a spinner while the Stack is read. Leave off where another spinner is running. */
    showProgress?: boolean
  } = {},
): Promise<Plugin> {
  const stackDirectory = options.blueprintDirectory ?? workDir
  const resolveBindings = createResourceBindingsResolver(stackDirectory, (directory) =>
    readResourceBindings(directory, options.onStackResolved),
  )

  if (!(await usesResourceDiscovery(workDir))) {
    debug('No discovery import in %s, not reading the Stack', workDir)
    // A worker that imports discovery before the plugin reads the Stack gets this message. A later
    // read replaces it with the bindings or its own error.
    process.env[RESOURCE_BINDINGS_ERROR_ENV] = OUTSIDE_CONFIG_MESSAGE
    delete process.env[RESOURCE_BINDINGS_ENV]
    return sanityResourceBindingsPlugin({resolveBindings})
  }

  const checkout = inspectCheckoutBlueprint(stackDirectory)
  const stackName =
    checkout && 'stackId' in checkout ? `Blueprint Stack ${checkout.stackId}` : 'Blueprint Stack'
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
 * Whether the studio's `sanity.config.*` imports a discovery module, with an `import` or `export`
 * declaration, a dynamic `import()` or `require()`. Comments and strings don't count. Only that
 * file is read, so a studio that looks resources up in other files must also import discovery in
 * `sanity.config.*`.
 *
 * @internal
 */
export async function usesResourceDiscovery(
  workDir: string,
  configPath?: string,
): Promise<boolean> {
  // A missing, duplicated or v2 config is reported by the command itself
  const path = configPath ?? (await tryFindStudioConfigPath(workDir).catch(() => null))
  if (!path) return false
  const source = await readFile(path, 'utf8').catch(() => '')
  if (!DISCOVERY_SPECIFIERS.some((specifier) => source.includes(specifier))) return false

  let program: unknown
  try {
    program = parseAst(source, {lang: CONFIG_LANGUAGES[extname(path)] ?? 'ts'})
  } catch {
    // The command fails on the config itself, with a clearer error
    return false
  }
  return importsModule(program, DISCOVERY_SPECIFIERS)
}

function importsModule(node: unknown, specifiers: string[]): boolean {
  if (Array.isArray(node)) return node.some((child) => importsModule(child, specifiers))
  if (typeof node !== 'object' || node === null) return false

  if (isModuleReference(node, specifiers)) return true
  return Object.values(node).some((child) => importsModule(child, specifiers))
}

function isModuleReference(node: object, specifiers: string[]): boolean {
  const isSpecifier = (value: unknown) =>
    typeof value === 'object' &&
    value !== null &&
    'value' in value &&
    typeof value.value === 'string' &&
    specifiers.includes(value.value)

  if (!('type' in node)) return false
  switch (node.type) {
    case 'CallExpression': {
      return (
        'callee' in node &&
        typeof node.callee === 'object' &&
        node.callee !== null &&
        'type' in node.callee &&
        node.callee.type === 'Identifier' &&
        'name' in node.callee &&
        node.callee.name === 'require' &&
        'arguments' in node &&
        Array.isArray(node.arguments) &&
        isSpecifier(node.arguments[0])
      )
    }
    case 'ExportAllDeclaration':
    case 'ExportNamedDeclaration':
    case 'ImportDeclaration':
    case 'ImportExpression': {
      return 'source' in node && isSpecifier(node.source)
    }
    default: {
      return false
    }
  }
}

/**
 * Returns a function that resolves the resource bindings for `workDir` once per process.
 *
 * A failure is not cached, so a later call retries. Every result is also written to
 * `process.env`, so the studio workers the command starts afterwards (schema extraction,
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
export async function readResourceBindings(
  workDir: string,
  onStackResolved?: (stack: CheckoutStack) => void,
): Promise<ResourceBinding[]> {
  const link = inspectCheckoutBlueprint(workDir)
  if (!link || 'unlinked' in link) {
    throw new Error(
      `${ERROR_PREFIX}\nNo Stack is linked to ${workDir}.\n` +
        'Run `sanity blueprints deploy` to create and deploy one, or `sanity blueprints config --edit` to link an existing Stack.',
    )
  }
  if ('error' in link || 'incompleteLink' in link) {
    throw new Error(`${ERROR_PREFIX}\n${describeStackLinkProblem(link)}`, {
      cause: 'error' in link ? link.error : undefined,
    })
  }

  onStackResolved?.(link)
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
