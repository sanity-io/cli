import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {createCachedVersionReader, importerOf} from '../importerOf.js'

describe('importerOf', () => {
  const versions: Record<string, string> = {
    '/p/.yarn/cache/pnp-plugin-npm-4.0.0-abc.zip/node_modules/pnp-plugin': '4.0.0',
    '/p/node_modules/.pnpm/@scope+plugin@2.0.0/node_modules/@scope/plugin': '2.0.0',
    '/p/node_modules/plugin': '1.0.0',
    '/p/node_modules/plugin/node_modules/nested': '3.0.0',
    'C:/p/node_modules/win-plugin': '5.0.0',
  }
  const readVersion = (dir: string) => versions[dir]

  test.each([
    ['/p/src/schema.ts', 'project'],
    ['/p/packages/local-plugin/src/index.ts', 'project'],
    ['/p/node_modules/plugin/dist/index.js', 'plugin@1.0.0'],
    ['/p/node_modules/plugin/node_modules/nested/index.js', 'nested@3.0.0'],
    [
      '/p/node_modules/.pnpm/@scope+plugin@2.0.0/node_modules/@scope/plugin/dist/index.mjs',
      '@scope/plugin@2.0.0',
    ],
    [
      '/p/.yarn/cache/pnp-plugin-npm-4.0.0-abc.zip/node_modules/pnp-plugin/index.js',
      'pnp-plugin@4.0.0',
    ],
    [String.raw`C:\p\node_modules\win-plugin\index.js`, 'win-plugin@5.0.0'],
    ['/p/node_modules/plugin/index.js?v=123', 'plugin@1.0.0'],
    ['/p/node_modules/no-version/index.js', 'no-version'],
    ['/p/node_modules/@scope', 'project'],
  ])('%s is attributed to %s', (id, expected) => {
    expect(importerOf(id, readVersion)).toBe(expected)
  })
})

describe('createCachedVersionReader', () => {
  let dir: string
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'export-usage-'))
  })
  afterEach(async () => {
    await rm(dir, {force: true, recursive: true})
    vi.restoreAllMocks()
  })

  test('reads the version from package.json once per package', async () => {
    const packageDir = path.join(dir, 'node_modules', 'plugin')
    await mkdir(packageDir, {recursive: true})
    await writeFile(path.join(packageDir, 'package.json'), '{"version":"1.2.3"}')

    const readVersion = createCachedVersionReader()
    expect(readVersion(packageDir)).toBe('1.2.3')

    await writeFile(path.join(packageDir, 'package.json'), '{"version":"9.9.9"}')
    expect(readVersion(packageDir)).toBe('1.2.3')
  })

  test('gives no version for missing or invalid package.json files', async () => {
    const invalid = path.join(dir, 'invalid')
    const noVersion = path.join(dir, 'no-version')
    await mkdir(invalid, {recursive: true})
    await mkdir(noVersion, {recursive: true})
    await writeFile(path.join(invalid, 'package.json'), '{')
    await writeFile(path.join(noVersion, 'package.json'), '{"version":1}')

    const readVersion = createCachedVersionReader()
    expect(readVersion(path.join(dir, 'missing'))).toBeUndefined()
    expect(readVersion(invalid)).toBeUndefined()
    expect(readVersion(noVersion)).toBeUndefined()
  })

  test('is used by default', async () => {
    const packageDir = path.join(dir, 'node_modules', 'plugin')
    await mkdir(packageDir, {recursive: true})
    await writeFile(path.join(packageDir, 'package.json'), '{"version":"1.2.3"}')

    expect(importerOf(path.join(packageDir, 'index.js'))).toBe('plugin@1.2.3')
  })
})
