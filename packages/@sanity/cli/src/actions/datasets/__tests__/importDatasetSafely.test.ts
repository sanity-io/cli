import {mkdir, mkdtemp, readFile, rm, symlink, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {Readable} from 'node:stream'
import {text} from 'node:stream/consumers'
import {pathToFileURL} from 'node:url'
import {gzipSync} from 'node:zlib'

import {sanityImport} from '@sanity/import'
import {c as createTar} from 'tar'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {importDatasetSafely} from '../importDatasetSafely.js'

vi.mock('@sanity/import', () => ({sanityImport: vi.fn()}))

const result = {numDocs: 1, warnings: []}
let directory: string

beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), 'sanity-import-test-'))
  vi.mocked(sanityImport).mockImplementation(async (input) => {
    if (input instanceof Readable) await text(input)
    return result
  })
})

afterEach(async () => {
  await rm(directory, {force: true, recursive: true})
  vi.resetAllMocks()
})

function asset(url: string): Buffer {
  return Buffer.from(
    JSON.stringify({_id: 'post', _type: 'post', media: [{_sanityAsset: `image@${url}`}]}),
  )
}

describe('importDatasetSafely', () => {
  test('accepts a local asset in the selected file’s directory', async () => {
    await writeFile(path.join(directory, 'example.png'), 'fixture')
    const data = asset('file://./example.png')
    const input = Readable.from([data.subarray(0, 18), data.subarray(18)])

    await expect(importDatasetSafely(input, {}, {localDirectory: directory})).resolves.toEqual(
      result,
    )
    expect(sanityImport).toHaveBeenCalledWith(
      expect.any(Readable),
      expect.objectContaining({assetFetch: expect.any(Function), assetsBase: directory}),
    )
  })

  test('refuses a local asset for a source without a local directory', async () => {
    const input = Readable.from([asset('file://./example.png')])
    await expect(importDatasetSafely(input, {}, {})).rejects.toThrow(
      'Document on line 1, media[0]._sanityAsset. Local asset files must be bundled in an archive',
    )
  })

  test('reports the field for a URL with credentials without printing the URL', async () => {
    const input = Readable.from([asset('https://example:fixture@example.com/example.png')])
    await expect(importDatasetSafely(input, {}, {})).rejects.toThrow(
      /^Document on line 1, media\[0\]\._sanityAsset\. Asset URLs cannot include login credentials\.$/,
    )
  })

  test('requires a local-directory opt-in for files elsewhere', async () => {
    const other = await mkdtemp(path.join(tmpdir(), 'sanity-import-other-test-'))
    try {
      const filename = path.join(other, 'example.png')
      await writeFile(filename, 'fixture')
      const data = asset(pathToFileURL(filename).href)
      await expect(
        importDatasetSafely(Readable.from([data]), {}, {localDirectory: directory}),
      ).rejects.toThrow('must stay inside the import directory')
      await expect(
        importDatasetSafely(
          Readable.from([data]),
          {},
          {
            allowOutsideLocalDirectory: true,
            localDirectory: directory,
          },
        ),
      ).resolves.toEqual(result)
    } finally {
      await rm(other, {force: true, recursive: true})
    }
  })

  test('checks the resolved location for local asset folders', async () => {
    const other = await mkdtemp(path.join(tmpdir(), 'sanity-import-link-test-'))
    try {
      await writeFile(path.join(other, 'example.png'), 'fixture')
      await symlink(other, path.join(directory, 'linked'), 'junction')
      const input = Readable.from([asset('file://./linked/example.png')])

      await expect(importDatasetSafely(input, {}, {localDirectory: directory})).rejects.toThrow(
        'must stay inside the import directory',
      )
    } finally {
      await rm(other, {force: true, recursive: true})
    }
  })

  test('preserves the contents of compressed NDJSON from a non-file source', async () => {
    const data = asset('https://example.com/example.png')
    const zipped = gzipSync(data)
    const input = Readable.from([zipped.subarray(0, 2), zipped.subarray(2)])
    vi.mocked(sanityImport).mockImplementationOnce(async (checked) => {
      expect(checked).toBeInstanceOf(Readable)
      expect(await text(checked as Readable)).toBe(data.toString('utf8'))
      return result
    })
    await expect(importDatasetSafely(input, {}, {})).resolves.toEqual(result)
  })

  test('passes a staged export folder with its bundled assets and metadata to the importer', async () => {
    const folder = path.join(directory, 'export')
    await mkdir(path.join(folder, 'images'), {recursive: true})
    await writeFile(path.join(folder, 'data.ndjson'), asset('file://./images/example.png'))
    await writeFile(path.join(folder, 'images', 'example.png'), 'fixture')
    await writeFile(path.join(folder, 'assets.json'), '{}')
    const archive = path.join(directory, 'export.tar.gz')
    await createTar({cwd: directory, file: archive, gzip: true}, ['export'])
    let stagedFolder = ''
    vi.mocked(sanityImport).mockImplementationOnce(async (input) => {
      expect(typeof input).toBe('string')
      stagedFolder = input as string
      expect(await readFile(path.join(stagedFolder, 'images', 'example.png'), 'utf8')).toBe(
        'fixture',
      )
      expect(await readFile(path.join(stagedFolder, 'assets.json'), 'utf8')).toBe('{}')
      return result
    })

    const input = Readable.from([await readFile(archive)])
    await expect(importDatasetSafely(input, {}, {})).resolves.toEqual(result)
    await expect(readFile(path.join(stagedFolder, 'data.ndjson'))).rejects.toMatchObject({
      code: 'ENOENT',
    })
  })

  test('leaves the existing fetch transport available when private URLs are authorized', async () => {
    const input = Readable.from([asset('https://example.com/example.png')])
    await importDatasetSafely(input, {}, {allowPrivateAssetUrls: true})
    expect(sanityImport).toHaveBeenCalledWith(expect.any(Readable), {})
  })
})
