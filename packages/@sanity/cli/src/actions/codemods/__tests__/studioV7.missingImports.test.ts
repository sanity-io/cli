import {mkdirSync, mkdtempSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {describe, expect, test} from 'vitest'

import {missingImports} from '../studioV7/missingImports.js'

const entry = {kind: 'runtime', note: ''} as const

const data = {
  moved: [
    {...entry, from: 'sanity', internal: false, name: 'useMoved', to: 'sanity/i18n'},
    {
      ...entry,
      from: 'sanity/router',
      internal: true,
      name: 'RouterMoved',
      to: 'sanity/_singletons',
    },
  ],
  removed: [
    {...entry, from: 'sanity', name: 'Removed'},
    {from: 'sanity', kind: 'type', name: 'RemovedType', note: ''} as const,
  ],
  removedEntries: ['sanity/desk'],
}

function plugin(manifest: object, files: Record<string, string>): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'studio-v7-missing-imports-'))
  writeFileSync(path.join(dir, 'package.json'), JSON.stringify({name: 'plugin', ...manifest}))
  for (const [name, code] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, name)), {recursive: true})
    writeFileSync(path.join(dir, name), code)
  }
  return dir
}

describe('missingImports', () => {
  test.each([
    ['a named import', `import {Removed} from 'sanity'`, ['`Removed` from `sanity`']],
    ['an aliased import', `import {useMoved as t} from 'sanity'`, ['`useMoved` from `sanity`']],
    ['a re-export', `export {Removed as Kept} from 'sanity'`, ['`Removed` from `sanity`']],
    ['an import path v7 no longer has', `import * as desk from 'sanity/desk'`, ['`sanity/desk`']],
    [
      'several imports of one path, once and in order',
      `import {useMoved, Removed} from 'sanity'; export {Removed} from 'sanity'`,
      ['`Removed`, `useMoved` from `sanity`'],
    ],
    [
      'several paths',
      `import {Removed} from 'sanity'; import {RouterMoved} from 'sanity/router'`,
      ['`Removed` from `sanity`', '`RouterMoved` from `sanity/router`'],
    ],
    ['nothing for the same name from another path', `import {Removed} from 'sanity/router'`, []],
    [
      'nothing for other imports',
      `import S, {Kept} from 'sanity'; import * as all from 'sanity'`,
      [],
    ],
    ['nothing for a re-export of a whole path', `export * from 'sanity'`, []],
    ['nothing for its own names', `const Removed = 1; export {Removed}`, []],
  ])('finds %s', async (_, code, expected) => {
    await expect(missingImports(plugin({}, {'index.js': code}), data)).resolves.toEqual(expected)
  })

  test('follows static, re-exported and lazy modules, and skips ones it cannot find', async () => {
    const dir = plugin(
      {main: './dist/index.js'},
      {
        'dist/a.js': `import {Removed} from 'sanity'; import './index.js'`,
        'dist/b/index.js': `import {useMoved} from 'sanity'`,
        'dist/index.js': `import './a'; export * from './b/index.js'; import './gone.js'
          const lazy = () => import('./lazy.mjs'); const other = (name) => import(name)`,
        'dist/lazy.mjs': `import 'sanity/desk'`,
      },
    )

    await expect(missingImports(dir, data)).resolves.toEqual([
      '`Removed`, `useMoved` from `sanity`',
      '`sanity/desk`',
    ])
  })

  test.each([
    ['the import condition', {exports: {'.': {import: './esm.js', require: './cjs.js'}}}],
    ['a browser build', {exports: {browser: './esm.js', default: './cjs.js'}}],
    ['the module field', {main: './cjs.js', module: './esm.js'}],
  ])('reads the file %s points at, not the others', async (_, manifest) => {
    const dir = plugin(manifest, {
      'cjs.js': `import {Removed} from 'sanity'`,
      'esm.js': `import {useMoved} from 'sanity'`,
    })

    await expect(missingImports(dir, data)).resolves.toEqual(['`useMoved` from `sanity`'])
  })

  test('leaves out types, for a plugin that ships its TypeScript source', async () => {
    const dir = plugin(
      {main: 'index.ts'},
      {
        'index.ts': `import type {Removed} from 'sanity'; import {type useMoved} from 'sanity'
          export type {Removed as Kept} from 'sanity'; import {RouterMoved} from 'sanity/router'
          import {RemovedType} from 'sanity'; import type {Pane} from 'sanity/desk'
          import {type PaneNode} from 'sanity/desk'`,
      },
    )

    await expect(missingImports(dir, data)).resolves.toEqual(['`RouterMoved` from `sanity/router`'])
  })

  test('rejects when the package has no main entry', async () => {
    const dir = plugin({exports: {'./other': './other.js'}}, {'other.js': ''})

    await expect(missingImports(dir, data)).rejects.toThrow('No "exports" main defined')
  })
})
