// Auto-updating builds leave the import-mapped packages external, so Rolldown has nothing to link
// their named imports against. Each static import of one resolves here to the installed entry, as in
// a build without auto-updates, and loads as a module that re-exports the entry's names from the
// external specifier: Rolldown checks the names, and the output still imports the external.
import {collectExports} from '@sanity/workbench-cli/build'
import escapeRegExp from 'lodash-es/escapeRegExp.js'
import {createIdResolver, type Plugin} from 'vite'

/** Whether a module stands in for a whole entry through a namespace import or `export *`. */
function importsWhole(code: string | null | undefined, specifier: string): boolean {
  const whole = String.raw`\b(?:import|export)\s*(?:[\w$]+\s*,\s*)?\*\s*(?:as\s+[\w$]+\s*)?from\s*["'\u0060]`
  return Boolean(code && new RegExp(`${whole}${escapeRegExp(specifier)}["'\u0060]`).test(code))
}

export function sanityImportMapExports({imports}: {imports: Record<string, string>}): Plugin {
  // Import map keys: `sanity` for the package, `sanity/` for its subpaths
  const importMapped = Object.keys(imports).map((key) =>
    key.endsWith('/')
      ? new RegExp(`^${escapeRegExp(key)}.+`)
      : new RegExp(`^${escapeRegExp(key)}$`),
  )
  const reexports = new Map<string, string>()
  let resolveInstalled: ReturnType<typeof createIdResolver> | undefined

  return {
    apply: 'build',
    applyToEnvironment: (environment) => environment.name === 'client',
    async load(id) {
      const specifier = reexports.get(id)
      if (specifier === undefined) return null

      // An entry can `export *` from another import-mapped package, which the build keeps external
      const names = await collectExports(
        {
          resolve: async (source, importer) => {
            const resolved = await resolveInstalled!(this.environment, source, importer)
            return resolved ? {id: resolved} : null
          },
        },
        id,
      )
      return `export {${names.map((name) => JSON.stringify(name)).join(', ')}} from ${JSON.stringify(specifier)}`
    },
    name: 'sanity/import-map-exports',
    resolveId: {
      filter: {id: importMapped},
      async handler(source, importer, {kind}) {
        if (kind !== 'import-statement' || !importer || reexports.has(importer)) return null
        // Re-exporting the names would turn the namespace into an object of named imports
        if (importsWhole(this.getModuleInfo(importer)?.code, source)) return null

        resolveInstalled ??= createIdResolver(this.environment.config)
        const id = await resolveInstalled(this.environment, source, importer)
        if (!id) return null
        reexports.set(id, source)
        return id
      },
      // Ahead of `esmExternalRequirePlugin`, which claims the same specifiers in a `pre` hook
      order: 'pre',
    },
  }
}
