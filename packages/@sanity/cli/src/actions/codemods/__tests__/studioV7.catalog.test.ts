import {mkdtempSync, readFileSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {describe, expect, test} from 'vitest'

import {catalogName, readCatalogs, resolveCatalog, updateCatalogs} from '../studioV7/catalog.js'

function workspace(files: Record<string, string>): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'studio-v7-catalog-'))
  for (const [name, content] of Object.entries(files)) writeFileSync(path.join(dir, name), content)
  return dir
}

describe('readCatalogs', () => {
  test('reads the default and named catalogs of pnpm-workspace.yaml', async () => {
    const dir = workspace({
      'package.json': '{}',
      'pnpm-workspace.yaml': `catalog:
  sanity: ^6.27.0
catalogs:
  default:
    react: ^19.2.0
  plugins:
    sanity-plugin-media: ^4.0.0
`,
    })

    const catalogs = await readCatalogs(dir)

    expect(catalogs?.file).toEqual({format: 'yaml', path: path.join(dir, 'pnpm-workspace.yaml')})
    expect(Object.fromEntries(catalogs!.entries)).toEqual({
      default: {react: '^19.2.0', sanity: '^6.27.0'},
      plugins: {'sanity-plugin-media': '^4.0.0'},
    })
  })

  test("reads Yarn's .yarnrc.yml", async () => {
    const dir = workspace({'.yarnrc.yml': 'catalog:\n  sanity: ^6.27.0\n', 'package.json': '{}'})

    expect((await readCatalogs(dir))?.file.format).toBe('yaml')
  })

  test("reads bun's catalogs in package.json, under workspaces too", async () => {
    const dir = workspace({
      'package.json': JSON.stringify({
        workspaces: {catalog: {sanity: '^6.27.0'}, catalogs: {ui: {'@sanity/ui': '^3.0.0'}}},
      }),
    })

    const catalogs = await readCatalogs(dir)

    expect(catalogs?.file.format).toBe('json')
    expect(Object.fromEntries(catalogs!.entries)).toEqual({
      default: {sanity: '^6.27.0'},
      ui: {'@sanity/ui': '^3.0.0'},
    })
  })

  test('finds none in a project without catalogs', async () => {
    expect(await readCatalogs(workspace({'package.json': '{}'}))).toBeUndefined()
  })
})

test('resolves catalog: specifiers to the range their catalog sets', async () => {
  const catalogs = await readCatalogs(
    workspace({
      'package.json': '{}',
      'pnpm-workspace.yaml': 'catalog:\n  sanity: ^6.27.0\ncatalogs:\n  x:\n    groq: ^6.0.0\n',
    }),
  )

  expect(catalogName('catalog:')).toBe('default')
  expect(catalogName('catalog:x')).toBe('x')
  expect(catalogName('^6.0.0')).toBeUndefined()
  expect(resolveCatalog('catalog:', 'sanity', catalogs)).toBe('^6.27.0')
  expect(resolveCatalog('catalog:default', 'sanity', catalogs)).toBe('^6.27.0')
  expect(resolveCatalog('catalog:x', 'groq', catalogs)).toBe('^6.0.0')
  expect(resolveCatalog('catalog:missing', 'groq', catalogs)).toBeUndefined()
})

describe('updateCatalogs', () => {
  test('changes only the values in YAML, quoting a range that needs it', async () => {
    const yaml = `packages:
  - 'apps/*'

# Shared versions
catalog:
  sanity: ^6.27.0 # the studio
  groq: '^6.27.0'
`
    const dir = workspace({'package.json': '{}', 'pnpm-workspace.yaml': yaml})
    const catalogs = (await readCatalogs(dir))!

    const failed = await updateCatalogs(catalogs, [
      {catalog: 'default', from: '^6.27.0', name: 'sanity', to: '>=7.0.0 <8'},
      {catalog: 'default', from: '^6.27.0', name: 'groq', to: '^7'},
      {catalog: 'default', from: '^1.0.0', name: 'missing', to: '^2'},
    ])

    expect(failed.map(({name}) => name)).toEqual(['missing'])
    expect(readFileSync(catalogs.file.path, 'utf8')).toBe(`packages:
  - 'apps/*'

# Shared versions
catalog:
  sanity: '>=7.0.0 <8' # the studio
  groq: '^7'
`)
  })

  test('edits a value once, however many updates name it, and refuses conflicting ones', async () => {
    const yaml = 'catalog:\n  sanity: ^6.27.0\n  react: ^19.3.1\n'
    const dir = workspace({'package.json': '{}', 'pnpm-workspace.yaml': yaml})
    const catalogs = (await readCatalogs(dir))!
    const update = {catalog: 'default', from: '^6.27.0', name: 'sanity', to: '^7'}

    const failed = await updateCatalogs(catalogs, [update, update, {...update, to: '^8'}])

    expect(failed).toEqual([{...update, to: '^8'}])
    expect(readFileSync(catalogs.file.path, 'utf8')).toBe(
      'catalog:\n  sanity: ^7\n  react: ^19.3.1\n',
    )
  })

  test('changes the entry in package.json, keeping its indentation', async () => {
    const dir = workspace({
      'package.json': `{\n    "workspaces": {\n        "catalog": {"sanity": "^6.27.0"}\n    }\n}\n`,
    })
    const catalogs = (await readCatalogs(dir))!

    expect(
      await updateCatalogs(catalogs, [
        {catalog: 'default', from: '^6.27.0', name: 'sanity', to: '^7'},
      ]),
    ).toEqual([])
    expect(JSON.parse(readFileSync(catalogs.file.path, 'utf8'))).toEqual({
      workspaces: {catalog: {sanity: '^7'}},
    })
    expect(readFileSync(catalogs.file.path, 'utf8')).toContain('\n    "workspaces"')
  })
})
