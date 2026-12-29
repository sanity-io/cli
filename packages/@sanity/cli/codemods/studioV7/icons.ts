// jscodeshift runs transforms from its own install
/* oxlint-disable n-js/no-unpublished-import */
import {type FileInfo, type JSCodeshift} from 'jscodeshift'

import {type ExportIndex, key, rewriteImports} from './imports'
import {type Finding} from './types'

const ICONS = '@sanity/icons'

/**
 * Icon names. Version 5 took them off the package root, and every `<Name>Icon` a version ever had
 * is at `@sanity/icons/<Name>` since 4.1.0. `Icon`, `icons`, `iconImports` and the types, none of
 * which end this way, are still on the root.
 */
const ICON_NAME = /\b([A-Z]\w*)Icon\b/g

const NO_ROOT_ICONS =
  'Since version 5, each icon has its own path, such as `@sanity/icons/Image`, and the root has none.'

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
export function readsRootIcons(j: JSCodeshift, {path, source}: FileInfo): boolean {
  return source.includes(ICONS) && rewriteImports(j, j(source), path, iconIndex(source)).length > 0
}

/** Says what changed on a use of the root the codemod can't tell the icons of. */
export function withIconNotes(findings: Finding[]): Finding[] {
  return findings.map((finding) =>
    finding.type === 'unsupported' && finding.from === ICONS && finding.name === '*'
      ? {...finding, note: NO_ROOT_ICONS}
      : finding,
  )
}
