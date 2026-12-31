import {mkdir, mkdtemp, readFile, rm, symlink, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {Readable} from 'node:stream'
import {text} from 'node:stream/consumers'
import {pathToFileURL} from 'node:url'
import {deflateSync, gzipSync} from 'node:zlib'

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

  test.each([
    'https://example.com/example.png\n',
    'https://example.com/example\r.png',
    'file://./example.png\u2028',
    'file://./example.png\u2029',
  ])('refuses line breaks in asset references before import', async (url) => {
    const input = Readable.from([asset(url)])
    await expect(importDatasetSafely(input, {}, {localDirectory: directory})).rejects.toThrow(
      'Document on line 1, media[0]._sanityAsset. Asset URLs cannot contain control characters or line breaks.',
    )
  })

  test.each(['https://./images/example.png', 'https://example.com/?source=file://./example.png'])(
    'refuses relative path markers inside remote asset references',
    async (url) => {
      await expect(
        importDatasetSafely(Readable.from([asset(url)]), {}, {localDirectory: directory}),
      ).rejects.toThrow('Only local file URLs can use relative asset paths.')
    },
  )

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

  test('lets the importer skip missing files under a confined directory', async () => {
    const input = asset('file://./missing/example.png')
    await expect(
      importDatasetSafely(
        Readable.from([input]),
        {allowFailingAssets: true},
        {localDirectory: directory},
      ),
    ).resolves.toEqual(result)
    expect(sanityImport).toHaveBeenCalledWith(
      expect.any(Readable),
      expect.objectContaining({allowFailingAssets: true}),
    )
  })

  test('keeps the directory boundary when missing files can be skipped', async () => {
    const input = asset('file://./../example.png')
    await expect(
      importDatasetSafely(
        Readable.from([input]),
        {allowFailingAssets: true},
        {localDirectory: directory},
      ),
    ).rejects.toThrow('must stay inside the import directory')
  })

  test('normalizes blank CRLF lines in streamed NDJSON', async () => {
    const first = JSON.stringify({_id: 'first', _type: 'post', title: 'blåbær'})
    const second = JSON.stringify({_id: 'second', _type: 'post'})
    const input = Readable.from([Buffer.from(`${first}\r\n\r`), Buffer.from(`\n${second}\r\n\r\n`)])
    vi.mocked(sanityImport).mockImplementationOnce(async (checked) => {
      expect(checked).toBeInstanceOf(Readable)
      expect(await text(checked as Readable)).toBe(`${first}\r\n\n${second}\r\n\n`)
      return result
    })

    await expect(importDatasetSafely(input, {}, {})).resolves.toEqual(result)
  })

  test('keeps the original line number when checking assets after a blank CRLF line', async () => {
    const input = Readable.from([Buffer.from('\r\n'), asset('file://./example.png')])

    await expect(importDatasetSafely(input, {}, {})).rejects.toThrow(
      'Document on line 2, media[0]._sanityAsset. Local asset files must be bundled in an archive',
    )
  })

  test.each([
    ['gzip', (data: Buffer) => gzipSync(data)],
    ['zlib', (data: Buffer) => deflateSync(data, {level: 2})],
  ])(
    'preserves the contents of %s-compressed NDJSON from a non-file source',
    async (_format, compress) => {
      const data = asset('https://example.com/example.png')
      const zipped = compress(data)
      const input = Readable.from([zipped.subarray(0, 2), zipped.subarray(2)])
      vi.mocked(sanityImport).mockImplementationOnce(async (checked) => {
        expect(checked).toBeInstanceOf(Readable)
        expect(await text(checked as Readable)).toBe(data.toString('utf8'))
        return result
      })
      await expect(importDatasetSafely(input, {}, {})).resolves.toEqual(result)
    },
  )

  test.each([
    ['export', true],
    ['x^export', false],
  ])(
    'passes staged folder %s with bundled assets and metadata to the importer',
    async (folderName, gzip) => {
      const folder = path.join(directory, folderName)
      await mkdir(path.join(folder, 'images'), {recursive: true})
      await mkdir(path.join(folder, 'files'))
      await writeFile(path.join(folder, 'data.ndjson'), asset('file://./images/example.png'))
      await writeFile(path.join(folder, 'images', 'example.png'), 'fixture')
      await writeFile(path.join(folder, 'files', 'attachment.ndjson'), 'attachment')
      await writeFile(path.join(folder, 'assets.json'), '{}')
      const archive = path.join(directory, gzip ? 'export.tar.gz' : 'export.tar')
      await createTar({cwd: directory, file: archive, gzip}, [folderName])
      let stagedFolder = ''
      vi.mocked(sanityImport).mockImplementationOnce(async (input) => {
        expect(typeof input).toBe('string')
        stagedFolder = input as string
        expect(await readFile(path.join(stagedFolder, 'images', 'example.png'), 'utf8')).toBe(
          'fixture',
        )
        expect(await readFile(path.join(stagedFolder, 'assets.json'), 'utf8')).toBe('{}')
        expect(await readFile(path.join(stagedFolder, 'files', 'attachment.ndjson'), 'utf8')).toBe(
          'attachment',
        )
        return result
      })

      const input = Readable.from([await readFile(archive)])
      await expect(importDatasetSafely(input, {}, {})).resolves.toEqual(result)
      await expect(readFile(path.join(stagedFolder, 'data.ndjson'))).rejects.toMatchObject({
        code: 'ENOENT',
      })
    },
  )

  test('lets an explicitly trusted local archive reference additional local files', async () => {
    const filename = path.join(directory, 'example.png')
    await writeFile(filename, 'fixture')
    await writeFile(path.join(directory, 'data.ndjson'), asset(pathToFileURL(filename).href))
    const archive = path.join(directory, 'export.tar')
    await createTar({cwd: directory, file: archive}, ['data.ndjson'])
    const input = Readable.from([await readFile(archive)])

    await expect(
      importDatasetSafely(input, {}, {allowOutsideLocalDirectory: true, localDirectory: directory}),
    ).resolves.toEqual(result)
  })

  test('normalizes blank CRLF lines in the staged archive document file', async () => {
    const document = asset('file://./images/example.png').toString('utf8')
    await mkdir(path.join(directory, 'images'))
    await writeFile(path.join(directory, 'images', 'example.png'), 'fixture')
    await writeFile(path.join(directory, 'data.ndjson'), `\r\n${document}\r\n\r\n`)
    const archive = path.join(directory, 'export.tar')
    await createTar({cwd: directory, file: archive}, ['data.ndjson', 'images'])
    vi.mocked(sanityImport).mockImplementationOnce(async (input) => {
      expect(typeof input).toBe('string')
      expect(await readFile(path.join(input as string, 'data.ndjson'), 'utf8')).toBe(
        `\n${document}\r\n\n`,
      )
      return result
    })

    await expect(
      importDatasetSafely(Readable.from([await readFile(archive)]), {}, {}),
    ).resolves.toEqual(result)
  })

  test('leaves the existing fetch transport available when private URLs are authorized', async () => {
    const input = Readable.from([asset('https://example.com/example.png')])
    await importDatasetSafely(input, {}, {allowPrivateAssetUrls: true})
    expect(sanityImport).toHaveBeenCalledWith(expect.any(Readable), {})
  })
})
