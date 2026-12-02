import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {basename, join} from 'node:path'
import {buffer} from 'node:stream/consumers'

import {list} from 'tar'
import {afterEach, beforeEach, describe, expect, test} from 'vitest'

import {createGzippedTarball} from '../createGzippedTarball.js'

let workDir: string

beforeEach(async () => {
  workDir = await mkdtemp(join(tmpdir(), 'tarball-'))
})

afterEach(async () => {
  await rm(workDir, {force: true, recursive: true})
})

describe('createGzippedTarball', () => {
  test('packs the directory under its own name, gzipped', async () => {
    const sourceDir = join(workDir, 'dist')
    await mkdir(join(sourceDir, 'static'), {recursive: true})
    await writeFile(join(sourceDir, 'index.html'), '<html></html>')
    await writeFile(join(sourceDir, 'static', 'app.js'), 'console.log(1)')

    const archive = await buffer(createGzippedTarball(sourceDir))
    const paths: string[] = []
    await list({input: new Uint8Array(archive), onEntry: (entry) => void paths.push(entry.path)})

    expect(archive.subarray(0, 2)).toEqual(Buffer.from([0x1f, 0x8b]))
    expect(paths.toSorted()).toEqual([
      `${basename(sourceDir)}/`,
      `${basename(sourceDir)}/index.html`,
      `${basename(sourceDir)}/static/`,
      `${basename(sourceDir)}/static/app.js`,
    ])
  })
})
