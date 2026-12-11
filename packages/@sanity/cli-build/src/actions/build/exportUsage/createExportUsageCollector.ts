import {classify} from './classify.js'
import {collectImports} from './collectImports.js'
import {createCachedVersionReader, importerOf} from './importerOf.js'
import {type DeprecatedExports, type ExportUsage, type ExportUsageKind} from './types.js'

/** Distinct `entry`/`name` pairs reported, keeping the trace and file small. */
export const MAX_REPORTED_IMPORTS = 500

/** @internal */
export interface ExportUsageCollector {
  /** Records the tracked imports of a module. Safe to call more than once per module. */
  add(code: string, id: string): void
  getUsage(sanityVersion: string): ExportUsage
}

/**
 * Collects internals and deprecated imports across one or more Vite builds.
 *
 * @param options - `deprecated` lists the deprecated names per public entry
 * @internal
 */
export function createExportUsageCollector(options: {
  deprecated: DeprecatedExports
}): ExportUsageCollector {
  const {deprecated} = options
  const readVersion = createCachedVersionReader()
  const found = new Map<
    string,
    {entry: string; importers: Set<string>; kind: ExportUsageKind; name: string}
  >()

  return {
    add(code, id) {
      if (id.startsWith('\0')) return

      const importer = importerOf(id, readVersion)
      if (importer === 'sanity' || importer.startsWith('sanity@')) return

      for (const {entry, name} of collectImports(code, id)) {
        const kind = classify(entry, name, deprecated)
        if (!kind) continue

        const key = `${entry}\0${name}`
        const existing = found.get(key)
        if (existing) {
          existing.importers.add(importer)
        } else {
          found.set(key, {entry, importers: new Set([importer]), kind, name})
        }
      }
    },

    getUsage(sanityVersion) {
      const imports = [...found.values()]
        .map(({entry, importers, kind, name}) => ({
          entry,
          importers: [...importers].toSorted(),
          kind,
          name,
        }))
        .toSorted((a, b) => a.entry.localeCompare(b.entry) || a.name.localeCompare(b.name))

      return {
        imports: imports.slice(0, MAX_REPORTED_IMPORTS),
        sanityVersion,
        version: 1,
        ...(imports.length > MAX_REPORTED_IMPORTS ? {truncated: true} : {}),
      }
    },
  }
}
