import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {afterEach, beforeEach, describe, expect, test} from 'vitest'

import {normalizeDeprecatedExports, readDeprecatedExports} from '../readDeprecatedExports.js'

describe('readDeprecatedExports', () => {
  let workDir: string

  beforeEach(async () => {
    workDir = await mkdtemp(path.join(tmpdir(), 'deprecated-exports-'))
  })
  afterEach(async () => {
    await rm(workDir, {force: true, recursive: true})
  })

  async function installSanity(exports: Record<string, string>, files: Record<string, string>) {
    const sanityDir = path.join(workDir, 'node_modules', 'sanity')
    await mkdir(path.join(sanityDir, 'lib'), {recursive: true})
    await writeFile(
      path.join(sanityDir, 'package.json'),
      JSON.stringify({exports, name: 'sanity', type: 'module', version: '7.0.0'}),
    )
    for (const [file, contents] of Object.entries(files)) {
      await writeFile(path.join(sanityDir, file), contents)
    }
  }

  test('reads the list shipped by sanity', async () => {
    await installSanity(
      {'.': './lib/index.js', './_deprecated-exports.json': './lib/_deprecated-exports.json'},
      {'lib/_deprecated-exports.json': JSON.stringify({sanity: ['a'], 'sanity/structure': ['b']})},
    )

    await expect(readDeprecatedExports(workDir)).resolves.toEqual({
      sanity: ['a'],
      'sanity/structure': ['b'],
    })
  })

  test('gives an empty list when sanity does not export the file', async () => {
    await installSanity({'.': './lib/index.js'}, {'lib/_deprecated-exports.json': '{"sanity":[]}'})

    await expect(readDeprecatedExports(workDir)).resolves.toEqual({})
  })

  test('gives an empty list when sanity is not installed', async () => {
    await expect(readDeprecatedExports(workDir)).resolves.toEqual({})
  })

  test('gives an empty list for invalid JSON', async () => {
    await installSanity(
      {'./_deprecated-exports.json': './lib/_deprecated-exports.json'},
      {'lib/_deprecated-exports.json': '{'},
    )

    await expect(readDeprecatedExports(workDir)).resolves.toEqual({})
  })
})

describe('normalizeDeprecatedExports', () => {
  test('maps export subpaths to specifiers', () => {
    expect(normalizeDeprecatedExports({'.': ['a'], './structure': ['b']})).toEqual({
      sanity: ['a'],
      'sanity/structure': ['b'],
    })
  })

  test('drops values that are not name lists', () => {
    expect(
      normalizeDeprecatedExports({sanity: ['a', 1], 'sanity/cli': 'b', 'sanity/router': null}),
    ).toEqual({sanity: ['a']})
  })

  test.each([null, [], 'sanity', 1])('gives an empty list for %j', (raw) => {
    expect(normalizeDeprecatedExports(raw)).toEqual({})
  })
})
