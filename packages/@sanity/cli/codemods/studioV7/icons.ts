import path from 'node:path'

// jscodeshift runs transforms from its own install
/* oxlint-disable n-js/no-unpublished-import, unicorn/no-array-callback-reference */
import {type Collection, type FileInfo, type JSCodeshift} from 'jscodeshift'

import {type ExportIndex, key, rewriteImports} from './imports'
import {type Finding} from './types'

const ICONS = '@sanity/icons'

/**
 * Icon names. Version 5 took them off the package root, and every `<Name>Icon` a version ever had
 * is at `@sanity/icons/<Name>` since 4.1.0. `Icon`, `icons`, `iconImports` and the types, none of
 * which end this way, are still on the root.
 */
const ICON_NAME = /\b([A-Z]\w*)Icon\b/g

const ICON_PATH = /^@sanity\/icons\/[A-Z]/

const NO_ROOT_ICONS =
  'Since version 5, each icon has its own path, such as `@sanity/icons/Image`, and the root has none.'

// The codemod adds the package only for code that already has a path, not for one written later
const ADD_ICONS =
  "If the project doesn't declare `@sanity/icons`, add version 5 to its dependencies before you import from a path."

/**
 * The package whose `@sanity/icons` `file` uses, and whether that has a path for each icon.
 * `option` is what `prepare` found, as JSON: the answer by directory, for each package that has
 * its own `@sanity/icons`.
 */
export function iconsPackageOf(
  option: unknown,
  file: string,
): {dir: string; hasPaths: boolean} | undefined {
  if (typeof option !== 'string') return undefined
  const packages: Record<string, boolean> = JSON.parse(option)
  const [closest] = Object.entries(packages)
    .filter(([dir]) => !path.relative(dir, file).startsWith('..'))
    .toSorted(([a], [b]) => b.length - a.length)
  return closest && {dir: closest[0], hasPaths: closest[1]}
}

/** An index of the moves of the icons `source` names. */
function iconIndex(source: string): ExportIndex {
  const moved: ExportIndex['moved'] = new Map()
  for (const [name, icon] of source.matchAll(ICON_NAME)) {
    const to = `${ICONS}/${icon}`
    moved.set(key(ICONS, name), {
      from: ICONS,
      internal: false,
      kind: 'runtime',
      name,
      note: `Moved to \`${to}\`.`,
      to,
    })
  }
  return {moved, removed: new Map(), removedEntries: new Set(), sources: new Set([ICONS])}
}

/** `index` with the moves of the icons `source` names, for a project whose icons have paths. */
export function withIconPaths(index: ExportIndex, source: string): ExportIndex {
  if (!source.includes(ICONS)) return index
  const icons = iconIndex(source)
  return {
    ...index,
    moved: new Map([...index.moved, ...icons.moved]),
    sources: new Set([...index.sources, ...icons.sources]),
  }
}

/** Whether the file reads icons from the package root, which version 5 breaks. Changes nothing. */
export function readsRootIcons(j: JSCodeshift, file: FileInfo): boolean {
  if (!file.source.includes(ICONS)) return false
  return rewriteImports(j, j(file.source), file.path, iconIndex(file.source)).length > 0
}

/** Whether the file has the path of an icon, such as one an earlier run wrote. */
export function usesIconPaths(j: JSCodeshift, root: Collection): boolean {
  return root.find(j.StringLiteral).some((path) => ICON_PATH.test(path.node.value))
}

/** Says what changed on a use of the root the codemod can't rewrite, and what to add first. */
export function withIconNotes(findings: Finding[]): Finding[] {
  return findings.map((finding) => {
    if (finding.type !== 'unsupported' || finding.from !== ICONS) return finding
    const note = finding.name === '*' ? NO_ROOT_ICONS : finding.note
    return {...finding, note: `${note} ${ADD_ICONS}`}
  })
}
