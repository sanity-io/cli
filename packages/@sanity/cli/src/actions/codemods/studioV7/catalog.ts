import {readFile, writeFile} from 'node:fs/promises'
import path from 'node:path'

import {isScalar, parseDocument} from 'yaml'

import {detectWorkspace} from '../../../util/packageManager/installationInfo/detectWorkspace.js'

/**
 * Where a workspace defines its catalogs: `pnpm-workspace.yaml` (pnpm), `.yarnrc.yml` (Yarn 4),
 * or the root `package.json`, at the top level or under `workspaces` (bun).
 */
interface CatalogFile {
  format: 'json' | 'yaml'
  path: string
}

/** A workspace's catalogs, by name (`default` for `catalog:`), each by package. */
export interface Catalogs {
  entries: Map<string, Record<string, string>>
  file: CatalogFile
}

/** A catalog entry the upgrade changes. */
export interface CatalogUpdate {
  /** The catalog's name: `default` for `catalog:`, `react19` for `catalog:react19`. */
  catalog: string
  from: string
  name: string
  to: string
}

type Ranges = Record<string, string>

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

/** The string values of an object: a catalog's ranges by package. */
function ranges(value: unknown): Ranges | undefined {
  if (!isRecord(value)) return undefined
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string',
    ),
  )
}

/** The catalogs `catalog` and `catalogs` define, with `catalog` as the default one. */
function catalogsOf(holder: unknown): Map<string, Ranges> {
  const entries = new Map<string, Ranges>()
  if (!isRecord(holder)) return entries
  for (const [name, value] of Object.entries(isRecord(holder.catalogs) ? holder.catalogs : {})) {
    const list = ranges(value)
    if (list) entries.set(name, list)
  }
  const fallback = ranges(holder.catalog)
  if (fallback) entries.set('default', {...entries.get('default'), ...fallback})
  return entries
}

/** The catalogs of the workspace `workDir` is in, or `undefined` when it defines none. */
export async function readCatalogs(workDir: string): Promise<Catalogs | undefined> {
  const {root} = await detectWorkspace(workDir)
  for (const name of ['pnpm-workspace.yaml', '.yarnrc.yml']) {
    const file = path.join(root, name)
    const text = await readFile(file, 'utf8').catch(() => '')
    if (!text) continue
    const entries = catalogsOf(parseDocument(text).toJS())
    if (entries.size > 0) return {entries, file: {format: 'yaml', path: file}}
  }
  const file = path.join(root, 'package.json')
  const manifest: unknown = await readFile(file, 'utf8')
    .then((text) => JSON.parse(text))
    .catch(() => null)
  const entries = isRecord(manifest)
    ? new Map([...catalogsOf(manifest), ...catalogsOf(manifest.workspaces)])
    : new Map<string, Ranges>()
  return entries.size > 0 ? {entries, file: {format: 'json', path: file}} : undefined
}

/** The catalog a `catalog:` specifier names: `default` for `catalog:` or `catalog:default`. */
export function catalogName(specifier: string): string | undefined {
  if (!specifier.startsWith('catalog:')) return undefined
  return specifier.slice('catalog:'.length).trim() || 'default'
}

/** The range a `catalog:` specifier stands for, or `undefined` when no catalog defines it. */
export function resolveCatalog(
  specifier: string,
  name: string,
  catalogs: Catalogs | undefined,
): string | undefined {
  const catalog = catalogName(specifier)
  return catalog === undefined ? undefined : catalogs?.entries.get(catalog)?.[name]
}

/** A range as a YAML scalar in the style it replaces: quoted the same way, or plain when it may be. */
function yamlScalar(range: string, quote: string): string {
  if (quote === "'") return `'${range.replaceAll("'", "''")}'`
  if (quote === '"') return JSON.stringify(range)
  // Characters that start something else in YAML, or a `: ` or ` #` inside, need quotes
  return /^[!"#%&'*,>?@[\]`{|}-]/.test(range) || /: | #/.test(range) ? `'${range}'` : range
}

/**
 * Writes `updates` to the catalog file, changing only the values: comments, quotes, order and
 * layout stay. Returns the updates it couldn't make, such as an entry another file defines.
 */
export async function updateCatalogs(
  {file}: Catalogs,
  updates: CatalogUpdate[],
): Promise<CatalogUpdate[]> {
  const text = await readFile(file.path, 'utf8')
  return file.format === 'yaml'
    ? updateYaml(file.path, text, updates)
    : updateJson(file.path, text, updates)
}

async function updateYaml(
  file: string,
  text: string,
  updates: CatalogUpdate[],
): Promise<CatalogUpdate[]> {
  const document = parseDocument(text)
  const failed: CatalogUpdate[] = []
  const edits: {end: number; start: number; value: string}[] = []
  for (const update of updates) {
    const paths =
      update.catalog === 'default'
        ? [
            ['catalog', update.name],
            ['catalogs', 'default', update.name],
          ]
        : [['catalogs', update.catalog, update.name]]
    const node = paths
      .map((at) => document.getIn(at, true))
      .find((found) => isScalar(found) && found.range)
    if (!isScalar(node) || !node.range) {
      failed.push(update)
      continue
    }
    const [start, end] = node.range
    const value = yamlScalar(update.to, text[start] ?? '')
    // One edit per value: a second at the same offsets would land in the text the first moved
    const same = edits.find((edit) => edit.start === start)
    if (same) {
      if (same.value !== value) failed.push(update)
      continue
    }
    edits.push({end, start, value})
  }
  // Edit from the end, so earlier offsets stay right
  let updated = text
  for (const {end, start, value} of edits.toSorted((a, b) => b.start - a.start)) {
    updated = `${updated.slice(0, start)}${value}${updated.slice(end)}`
  }
  if (edits.length > 0) await writeFile(file, updated)
  return failed
}

async function updateJson(
  file: string,
  text: string,
  updates: CatalogUpdate[],
): Promise<CatalogUpdate[]> {
  const manifest: unknown = JSON.parse(text)
  if (!isRecord(manifest)) return updates
  const holders = [manifest, manifest.workspaces].filter((holder) => isRecord(holder))
  const failed: CatalogUpdate[] = []
  let changed = false
  for (const update of updates) {
    // The objects that may hold the entry, in the order `readCatalogs` reads them
    const lists = holders.flatMap((holder) => {
      const named = isRecord(holder.catalogs) ? holder.catalogs[update.catalog] : undefined
      return update.catalog === 'default' ? [named, holder.catalog] : [named]
    })
    const list = lists.find(
      (candidate): candidate is Record<string, unknown> =>
        isRecord(candidate) && typeof candidate[update.name] === 'string',
    )
    if (!list) {
      failed.push(update)
      continue
    }
    list[update.name] = update.to
    changed = true
  }
  if (changed) {
    const indent = /^([ \t]+)"/m.exec(text)?.[1] ?? 2
    await writeFile(file, `${JSON.stringify(manifest, null, indent)}\n`)
  }
  return failed
}
