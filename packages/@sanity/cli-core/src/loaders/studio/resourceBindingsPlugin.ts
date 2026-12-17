import {type Plugin} from 'vite'

/**
 * The modules that look resources up: `@sanity/blueprints/discovery`, and the deprecated
 * `@sanity/resource-bindings` that re-exports it. Both are listed so the dev server's dependency
 * pre-bundling doesn't hide the re-export's import from the plugin.
 *
 * @internal
 */
export const DISCOVERY_SPECIFIERS = ['@sanity/blueprints/discovery', '@sanity/resource-bindings']
const VIRTUAL_PREFIX = '\0sanity-resource-bindings:'

/**
 * Resolved resource bindings, as a JSON array, for the studio workers that `sanity dev`,
 * `sanity build` and `sanity preview` start.
 *
 * @internal
 */
export const RESOURCE_BINDINGS_ENV = 'SANITY_INTERNAL_RESOURCE_BINDINGS'

/**
 * The error that resolving the resource bindings failed with, for the same studio workers.
 *
 * @internal
 */
export const RESOURCE_BINDINGS_ERROR_ENV = 'SANITY_INTERNAL_RESOURCE_BINDINGS_ERROR'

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
  /** Called the first time something imports discovery, and again after a failure. */
  resolveBindings: () => Promise<ResourceBinding[]>
}

/**
 * Makes `resources.*` from `@sanity/blueprints/discovery` work outside a Blueprints deploy.
 *
 * Imports of the discovery module are redirected to a virtual module that re-exports it and
 * sets the bindings global first. The bindings are resolved the first time something imports
 * discovery, so studios that don't use it never need them. A failed resolution is not cached,
 * so the next load retries.
 *
 * Deploy builds must not use this plugin: Brett fills in the bindings when the bundle is uploaded.
 *
 * @internal
 */
export function sanityResourceBindingsPlugin(options: ResourceBindingsPluginOptions): Plugin {
  const {resolveBindings} = options
  let pending: Promise<ResourceBinding[]> | undefined

  function getBindings() {
    pending ??= resolveBindings().catch((error: unknown) => {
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

      const target = id.slice(VIRTUAL_PREFIX.length)
      const bindings = await getBindings().catch((error: unknown) => {
        // The message says how to fix it; a stack into the CLI would only bury it
        const failure = new Error(error instanceof Error ? error.message : String(error))
        failure.stack = ''
        throw failure
      })
      // The global is set after discovery has loaded, so this relies on discovery reading it when
      // a lookup is called, not when it loads
      return [
        `export * from ${JSON.stringify(target)}`,
        `globalThis.__SANITY_RESOURCE_BINDINGS__ = JSON.parse(${JSON.stringify(JSON.stringify(bindings))})`,
      ].join('\n')
    },
    name: 'sanity/resource-bindings',
    async resolveId(source, importer, options) {
      if (!DISCOVERY_SPECIFIERS.includes(source)) return null

      // Resolved from the real importer, so a package that imports discovery uses its own copy.
      // The re-export then points at that file, not a specifier resolved from the studio root.
      const resolved = await this.resolve(source, importer, {...options, skipSelf: true})
      if (!resolved || resolved.external) return null
      return `${VIRTUAL_PREFIX}${resolved.id}`
    },
  }
}

/**
 * The resource bindings plugin for a studio worker, fed from the bindings the command resolved
 * in the main process. Returns no plugin when neither variable is set, as in classic mode and
 * deploys, which get their bindings from Brett at upload.
 *
 * @internal
 */
export function resourceBindingsPluginFromEnv(env: NodeJS.ProcessEnv = process.env): Plugin[] {
  const bindings = env[RESOURCE_BINDINGS_ENV]
  const error = env[RESOURCE_BINDINGS_ERROR_ENV]
  if (bindings === undefined && error === undefined) return []

  return [
    sanityResourceBindingsPlugin({
      resolveBindings: async () => {
        if (bindings === undefined) throw new Error(error)
        return JSON.parse(bindings) as ResourceBinding[]
      },
    }),
  ]
}
