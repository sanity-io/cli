import {readFile} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'

import {moduleResolve} from 'import-meta-resolve'
import {parseSync} from 'vite'

import {type StudioV7Data} from '../../../../codemods/studioV7/types.js'

type ExportData = Pick<StudioV7Data, 'moved' | 'removed' | 'removedEntries'>

interface PluginManifest {
  exports?: unknown
  main?: string
  module?: string
  name?: string
}

/** The export conditions `sanity build` resolves a plugin with. */
const CONDITIONS = new Set(['browser', 'default', 'import', 'module', 'production'])

/** What a relative import can leave off, for packages built for a bundler. */
const SUFFIXES = ['', '.js', '.mjs', '/index.js', '/index.mjs']

/** The file a studio loads when it imports the package installed in `dir`. */
async function entryOf(dir: string): Promise<string> {
  const file = path.join(dir, 'package.json')
  const manifest: PluginManifest = JSON.parse(await readFile(file, 'utf8'))
  if (manifest.exports && manifest.name) {
    return fileURLToPath(moduleResolve(manifest.name, pathToFileURL(file), CONDITIONS))
  }
  return path.resolve(dir, manifest.module ?? manifest.main ?? 'index.js')
}

async function readModule(file: string): Promise<{code: string; file: string} | undefined> {
  for (const suffix of SUFFIXES) {
    const code = await readFile(file + suffix, 'utf8').catch(() => null)
    if (code !== null) return {code, file: file + suffix}
  }
  return undefined
}

/** Every module `code` imports or re-exports from, with the names it takes. Types don't count. */
function importsOf(file: string, code: string): {from: string; names: string[]}[] {
  const {module} = parseSync(file, code)
  return [
    ...module.staticImports
      .filter(({entries}) => entries.length === 0 || entries.some(({isType}) => !isType))
      .map(({entries, moduleRequest}) => ({
        from: moduleRequest.value,
        names: entries.flatMap(({importName, isType}) => (isType ? [] : (importName.name ?? []))),
      })),
    ...module.staticExports.flatMap(({entries}) =>
      entries.flatMap(({importName, isType, moduleRequest}) =>
        moduleRequest && !isType
          ? [{from: moduleRequest.value, names: importName.name ? [importName.name] : []}]
          : [],
      ),
    ),
    // The parser gives only the position of `import('./chunk.js')`
    ...module.dynamicImports.map(({moduleRequest: {end, start}}) => ({
      from: code.slice(start, end).replaceAll(/^["'`]|["'`]$/g, ''),
      names: [],
    })),
  ]
}

/**
 * What the package installed in `dir` imports that Studio v7 moved or removed, by import path.
 * Follows the package's own modules from its main entry, so files a studio doesn't load aren't
 * counted. Reads the code without running it.
 */
export async function missingImports(dir: string, data: ExportData): Promise<string[]> {
  // A type imported without `type` is dropped by the build, so only runtime exports can be missing
  const gone = new Set(
    [...data.moved, ...data.removed]
      .filter(({kind}) => kind !== 'type')
      .map(({from, name}) => `${from}\0${name}`),
  )
  const goneEntries = new Set(data.removedEntries)
  const missing = new Map<string, Set<string>>()

  const files = new Set([await entryOf(dir)])
  for (const requested of files) {
    const found = await readModule(requested)
    if (!found) continue
    for (const {from, names} of importsOf(found.file, found.code)) {
      if (from.startsWith('.')) {
        files.add(path.resolve(path.dirname(found.file), from))
      } else if (goneEntries.has(from)) {
        missing.set(from, new Set())
      } else {
        for (const name of names.filter((imported) => gone.has(`${from}\0${imported}`))) {
          missing.set(from, (missing.get(from) ?? new Set()).add(name))
        }
      }
    }
  }

  return [...missing].map(([from, names]) =>
    names.size === 0
      ? `\`${from}\``
      : `${[...names]
          .toSorted()
          .map((name) => `\`${name}\``)
          .join(', ')} from \`${from}\``,
  )
}
