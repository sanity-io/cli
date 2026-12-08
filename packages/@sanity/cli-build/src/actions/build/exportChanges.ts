import path from 'node:path'

// Placeholder until the migration page exists
const STUDIO_V7_HELP_URL = 'https://www.sanity.io/docs/help/v6-to-v7'
// A longer removal note is left to the help page, to keep the line short
const MAX_NOTE_LENGTH = 80

type ReadJson = (file: string) => Promise<unknown>

interface PackageJson {
  exports?: unknown
  name?: string
}

function filesOf(target: unknown): string[] {
  if (typeof target === 'string') return [target]
  if (typeof target !== 'object' || target === null) return []
  return Object.values(target).flatMap((value) => filesOf(value))
}

/** The entry of the installed `sanity` package that a built file is the file of, such as `sanity/structure`. */
async function sanityEntryOf(
  file: string,
  readJson: ReadJson,
): Promise<{entry: string; root: string} | undefined> {
  for (let dir = path.dirname(file); dir !== path.dirname(dir); dir = path.dirname(dir)) {
    const pkg = (await readJson(path.join(dir, 'package.json'))) as PackageJson | undefined
    if (!pkg?.name) continue
    if (pkg.name !== 'sanity' || typeof pkg.exports !== 'object' || pkg.exports === null)
      return undefined

    for (const [key, target] of Object.entries(pkg.exports)) {
      if (filesOf(target).some((target) => path.resolve(dir, target) === path.resolve(file))) {
        return {entry: key === '.' ? 'sanity' : `sanity/${key.replace(/^\.\//, '')}`, root: dir}
      }
    }
    return undefined
  }
  return undefined
}

/**
 * Says what Studio v7 did with an export that a `sanity` entry doesn't have, from the
 * `lib/export-changes.json` list the installed `sanity` ships. Nothing for a name the list doesn't
 * have, or a `sanity` without the list.
 */
export async function exportChangeHelp(
  exporter: string,
  name: string,
  readJson: ReadJson,
): Promise<string | undefined> {
  const found = await sanityEntryOf(exporter, readJson)
  if (!found) return undefined

  const changes = (await readJson(path.join(found.root, 'lib', 'export-changes.json'))) as
    | Record<string, Record<string, {movedTo?: unknown; removed?: unknown}> | undefined>
    | undefined
  const change = changes?.[found.entry]?.[name]
  if (typeof change?.movedTo === 'string') {
    return `\`${name}\` moved to \`${change.movedTo}\` in Studio v7. See ${STUDIO_V7_HELP_URL}`
  }
  if (typeof change?.removed === 'string') {
    const note = change.removed.replace(/^Removed in v7\.\s*/, '')
    const short = note.length <= MAX_NOTE_LENGTH && !note.includes(STUDIO_V7_HELP_URL)
    return `\`${name}\` was removed in Studio v7.${short ? ` ${note}` : ''} See ${STUDIO_V7_HELP_URL}`
  }
  return undefined
}
