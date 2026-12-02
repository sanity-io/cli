import {mkdir, mkdtemp, readFile, rm, stat, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {list} from 'tar'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {archiveDir} from '../archiveDir.js'

let workDir: string

beforeEach(async () => {
  workDir = await mkdtemp(join(tmpdir(), 'archive-dir-'))
})

afterEach(async () => {
  await rm(workDir, {force: true, recursive: true})
})

describe('archiveDir', () => {
  test('writes the directory contents to a gzipped tarball and reports progress', async () => {
    const backupDir = join(workDir, 'backup')
    await mkdir(join(backupDir, 'files'), {recursive: true})
    await writeFile(join(backupDir, 'data.ndjson'), '{"_id":"a"}\n')
    await writeFile(join(backupDir, 'files', 'a.txt'), 'hello')
    const outFile = join(workDir, 'backup.tar.gz')
    const progress = vi.fn()

    await archiveDir(backupDir, outFile, progress)

    const paths: string[] = []
    await list({file: outFile, onEntry: (entry) => void paths.push(entry.path)})
    expect(paths.toSorted()).toEqual(['./', './data.ndjson', './files/', './files/a.txt'])
    expect((await stat(outFile)).size).toBeGreaterThan(0)
    expect((await readFile(outFile)).subarray(0, 2)).toEqual(Buffer.from([0x1f, 0x8b]))
    expect(progress).toHaveBeenCalled()
  })
})
