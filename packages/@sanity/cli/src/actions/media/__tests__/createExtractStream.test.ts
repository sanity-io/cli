import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Readable} from 'node:stream'
import {pipeline} from 'node:stream/promises'

import {nodeReadableFromWeb} from '@sanity/cli-core/request'
import {create} from 'tar'
import {afterEach, beforeEach, describe, expect, test} from 'vitest'

import {createExtractStream} from '../createExtractStream.js'

let workDir: string

beforeEach(async () => {
  workDir = await mkdtemp(join(tmpdir(), 'create-extract-stream-'))
})

afterEach(async () => {
  await rm(workDir, {force: true, recursive: true})
})

const createTarball = async (fileContent = 'hello'): Promise<Buffer> => {
  const sourceDir = join(workDir, 'source')
  await mkdir(join(sourceDir, 'files'), {recursive: true})
  await writeFile(join(sourceDir, 'data.ndjson'), '{"_id":"a"}\n')
  await writeFile(join(sourceDir, 'files', 'a.txt'), fileContent)
  const chunks: Buffer[] = []
  for await (const chunk of nodeReadableFromWeb(create({cwd: sourceDir}, ['.']))) {
    chunks.push(Buffer.from(chunk))
  }
  return Buffer.concat(chunks)
}

describe('createExtractStream', () => {
  test('resolves the pipeline once every entry is on disk', async () => {
    const tarball = await createTarball()
    const outputDir = join(workDir, 'output')
    await mkdir(outputDir)

    await pipeline(Readable.from([tarball]), createExtractStream(outputDir))

    expect(await readFile(join(outputDir, 'files', 'a.txt'), 'utf8')).toBe('hello')
  })

  test('rejects the pipeline when extraction fails before the source ends', async () => {
    const tarball = await createTarball('a'.repeat(2_000_000))
    const outputFile = join(workDir, 'not-a-directory')
    await writeFile(outputFile, '')
    const chunks = Array.from({length: Math.ceil(tarball.length / 16_384)}, (_, index) =>
      tarball.subarray(index * 16_384, (index + 1) * 16_384),
    )

    await expect(pipeline(Readable.from(chunks), createExtractStream(outputFile))).rejects.toThrow(
      'ENOTDIR',
    )
  })
})
