import path from 'node:path'

import {describe, expect, test} from 'vitest'

import {exportChangeHelp} from '../exportChanges.js'

const root = path.resolve('/studio/node_modules/sanity')
const p = (...segments: string[]) => path.join(root, ...segments)

const exportChanges = {
  sanity: {
    noop: {removed: 'Removed in v7. Use an empty function, `() => {}`, instead.'},
    Preview: {movedTo: 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver/lazy'},
    useSource: {
      removed:
        'Removed in v7. Use `useWorkspace` from `sanity` instead: each workspace is a single source now, with the same properties.',
    },
    useTimeAgo: {
      removed:
        'Removed in v7. See "Rewrite code that uses removed exports" at https://www.sanity.io/docs/help/v6-to-v7.',
    },
  },
  'sanity/desk': {deskTool: {movedTo: 'sanity/structure', name: 'structureTool'}},
  'sanity/structure': {
    useDocumentPane: {
      movedTo: 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver/structure',
    },
  },
}

function reader(files: Record<string, unknown>) {
  return async (file: string) => files[path.resolve(file)]
}

const installed = reader({
  [p('lib', 'export-changes.json')]: exportChanges,
  [p('lib', 'package.json')]: {type: 'module'},
  [p('package.json')]: {
    exports: {
      '.': './lib/index.js',
      './bundle.css': {browser: './lib/bundle.css', default: './lib/bundle-css.js'},
      './internal': null,
      './structure': './lib/structure.js',
    },
    name: 'sanity',
  },
})

describe('exportChangeHelp', () => {
  test('says where a moved export lives now', async () => {
    expect(await exportChangeHelp(p('lib', 'index.js'), 'Preview', installed)).toBe(
      '`Preview` moved to `sanity/_dangerously_use_private_internals_that_do_not_follow_semver/lazy` in Studio v7. See https://www.sanity.io/docs/help/v6-to-v7',
    )
    expect(await exportChangeHelp(p('lib', 'structure.js'), 'useDocumentPane', installed)).toBe(
      '`useDocumentPane` moved to `sanity/_dangerously_use_private_internals_that_do_not_follow_semver/structure` in Studio v7. See https://www.sanity.io/docs/help/v6-to-v7',
    )
  })

  test('says a removed export was removed, with its note only when the note is short', async () => {
    expect(await exportChangeHelp(p('lib', 'index.js'), 'noop', installed)).toBe(
      '`noop` was removed in Studio v7. Use an empty function, `() => {}`, instead. See https://www.sanity.io/docs/help/v6-to-v7',
    )
    expect(await exportChangeHelp(p('lib', 'index.js'), 'useSource', installed)).toBe(
      '`useSource` was removed in Studio v7. See https://www.sanity.io/docs/help/v6-to-v7',
    )
    expect(await exportChangeHelp(p('lib', 'index.js'), 'useTimeAgo', installed)).toBe(
      '`useTimeAgo` was removed in Studio v7. See https://www.sanity.io/docs/help/v6-to-v7',
    )
  })

  test('has nothing for a name the list does not have, or another entry', async () => {
    expect(
      await exportChangeHelp(p('lib', 'index.js'), 'NotARealExport', installed),
    ).toBeUndefined()
    expect(await exportChangeHelp(p('lib', 'structure.js'), 'Preview', installed)).toBeUndefined()
    expect(await exportChangeHelp(p('lib', 'chunk-abc.js'), 'Preview', installed)).toBeUndefined()
  })

  test('has nothing for a sanity without the list', async () => {
    const withoutList = reader({
      [p('package.json')]: {exports: {'.': './lib/index.js'}, name: 'sanity'},
    })

    expect(await exportChangeHelp(p('lib', 'index.js'), 'Preview', withoutList)).toBeUndefined()
  })

  test('has nothing for a module of another package, or of no package', async () => {
    const other = path.resolve('/studio/node_modules/@sanity/ui')
    const otherPackage = reader({
      [p('lib', 'export-changes.json')]: exportChanges,
      [path.join(other, 'package.json')]: {exports: {'.': './dist/index.js'}, name: '@sanity/ui'},
    })
    const noExports = reader({[p('package.json')]: {name: 'sanity'}})

    expect(
      await exportChangeHelp(path.join(other, 'dist', 'index.js'), 'Preview', otherPackage),
    ).toBeUndefined()
    expect(await exportChangeHelp(p('lib', 'index.js'), 'Preview', noExports)).toBeUndefined()
    expect(await exportChangeHelp(p('lib', 'index.js'), 'Preview', reader({}))).toBeUndefined()
  })
})
