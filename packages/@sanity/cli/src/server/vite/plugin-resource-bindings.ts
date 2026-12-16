import {StackReadError} from '@sanity/blueprints/resolve'
import {type Plugin} from 'vite'

import {getDeployedStack} from '../../services/blueprints.js'
import {getCheckoutBlueprint} from '../../util/checkoutBlueprint.js'

const DISCOVERY_SPECIFIERS = ['@sanity/blueprints/discovery', '@sanity/resource-bindings']
const VIRTUAL_PREFIX = '\0sanity-resource-bindings:'
const ERROR_PREFIX =
  "Couldn't load the Blueprint resources that this studio looks up with `resources`."

/**
 * A deployed Stack resource, in the shape `@sanity/blueprints/discovery` reads from
 * `globalThis.__SANITY_RESOURCE_BINDINGS__`.
 *
 * @internal
 */
export interface ResourceBinding {
  id: string
  name: string
  type: string
}

interface ResourceBindingsPluginOptions {
  /** Studio or app root, used to find the linked Stack. */
  workDir: string

  /** Reads the bindings. Defaults to reading the linked Stack with the CLI token. */
  resolveBindings?: (workDir: string) => Promise<ResourceBinding[]>
}

/**
 * Makes `resources.*` from `@sanity/blueprints/discovery` work outside a Blueprints deploy.
 *
 * Imports of the discovery module are redirected to a virtual module that re-exports it and
 * sets the bindings global first. The linked Stack is read the first time something imports
 * discovery, so studios that don't use it never read the Stack. A failed read is not cached,
 * so a reload after `sanity login` or `sanity blueprints deploy` retries.
 *
 * Deploy builds must not use this plugin: Brett fills in the bindings when the bundle is uploaded.
 *
 * @internal
 */
export function sanityResourceBindingsPlugin(options: ResourceBindingsPluginOptions): Plugin {
  const {resolveBindings = readResourceBindings, workDir} = options
  let pending: Promise<ResourceBinding[]> | undefined

  function getBindings() {
    pending ??= resolveBindings(workDir).catch((error: unknown) => {
      pending = undefined
      throw error
    })
    return pending
  }

  return {
    config: () => ({optimizeDeps: {exclude: DISCOVERY_SPECIFIERS}}),
    enforce: 'pre',
    async load(id) {
      if (!id.startsWith(VIRTUAL_PREFIX)) return null

      const specifier = id.slice(VIRTUAL_PREFIX.length)
      const bindings = await getBindings()
      return [
        `export * from ${JSON.stringify(specifier)}`,
        `globalThis.__SANITY_RESOURCE_BINDINGS__ = JSON.parse(${JSON.stringify(JSON.stringify(bindings))})`,
      ].join('\n')
    },
    name: 'sanity/server/resource-bindings',
    resolveId(source, importer) {
      if (!DISCOVERY_SPECIFIERS.includes(source) || importer?.startsWith(VIRTUAL_PREFIX)) {
        return null
      }
      return `${VIRTUAL_PREFIX}${source}`
    },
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
    ;({resources} = await getDeployedStack({scopeId, scopeType, stackId}))
  } catch (cause) {
    throw new Error(`${ERROR_PREFIX}\n${stackReadMessage(stackId, cause)}`, {cause})
  }

  const bindings = resources.flatMap(({externalId, name, type}) =>
    externalId ? [{id: externalId, name, type}] : [],
  )
  if (bindings.length === 0) {
    throw new Error(
      `${ERROR_PREFIX}\nStack ${stackId} hasn't been deployed yet, so its resources have no IDs. ` +
        'Local development needs a deployment first.\nRun `sanity blueprints deploy`, then restart `sanity dev`.',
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
  return cause instanceof Error ? cause.message : String(cause)
}
