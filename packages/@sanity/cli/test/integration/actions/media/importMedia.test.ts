import {mkdtemp, readFile, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {gunzipSync, gzipSync} from 'node:zlib'

import {SanityClient} from '@sanity/client'
import {lastValueFrom, of, toArray} from 'rxjs'
import {describe, expect, it, vi} from 'vitest'

import {createMockClient} from '../../../../src/actions/media/__tests__/createMockClient.js'
import {
  type AssetWithAspects,
  resolveSource,
  setAspects,
} from '../../../../src/actions/media/importMedia.js'

const mocks = vi.hoisted(() => ({
  getProjectCliClient: vi.fn(),
}))

const mockGetProjectCliClient = mocks.getProjectCliClient
mockGetProjectCliClient.mockResolvedValue({} as SanityClient)

describe('resolveSource', () => {
  it('accepts a directory source', async () => {
    const [result] = await lastValueFrom(
      resolveSource({
        sourcePath: path.resolve(__dirname, './fixtures/test-media-library-directory'),
      }).pipe(toArray()),
    )

    expect(result.aspectsNdjsonPath).toMatch(/data\.ndjson$/)

    expect(result.files).toEqual(['files/4b1cf41766d3671f22f2c614c278f60493e28474.zip'])

    expect(result.images).toEqual([
      'images/2167dbd2135fce8298cc1448eeb512ed60b3224b-5472x3648.jpg',
      'images/a2e6ee830963242992e07afd2773b02a65821939-166x112.jpg',
    ])

    expect(result.workingPath).toMatch(/\/test-media-library-directory$/)
  })

  it('accepts a tar.gz source', async () => {
    const [result] = await lastValueFrom(
      resolveSource({
        sourcePath: path.resolve(__dirname, './fixtures/test-media-library-archive.tar.gz'),
      }).pipe(toArray()),
    )

    expect(result.aspectsNdjsonPath).toMatch(/data\.ndjson$/)

    expect(result.files).toEqual(['files/4b1cf41766d3671f22f2c614c278f60493e28474.zip'])

    expect(result.images).toEqual([
      'images/2167dbd2135fce8298cc1448eeb512ed60b3224b-5472x3648.jpg',
      'images/a2e6ee830963242992e07afd2773b02a65821939-166x112.jpg',
    ])

    expect(result.workingPath).toMatch(/\/test-media-library-export/)
  })

  it('accepts a tar.gz source padded to large tar records', async () => {
    // Like `tar -b 256`: zero padding after the end-of-archive marker.
    const recordSize = 128 * 1024
    const archive = gunzipSync(
      await readFile(path.resolve(__dirname, './fixtures/test-media-library-archive.tar.gz')),
    )
    const padded = Buffer.alloc(Math.ceil(archive.length / recordSize + 1) * recordSize)
    archive.copy(padded)
    const sourcePath = path.join(
      await mkdtemp(path.join(tmpdir(), 'media-import-')),
      'padded.tar.gz',
    )
    await writeFile(sourcePath, gzipSync(padded))

    const [result] = await lastValueFrom(resolveSource({sourcePath}).pipe(toArray()))

    expect(result.images).toEqual([
      'images/2167dbd2135fce8298cc1448eeb512ed60b3224b-5472x3648.jpg',
      'images/a2e6ee830963242992e07afd2773b02a65821939-166x112.jpg',
    ])
  })
})

describe('setAspects', () => {
  it('performs no mutations if there are no aspects to import', async () => {
    const {client, transactions} = createMockClient()

    await lastValueFrom(
      of<AssetWithAspects>({
        aspects: undefined,
        assetIds: ['a', 'drafts.a'],
        isExistingAsset: false,
        originalFilename: 'a.jpg',
        sha1Hash: 'hash',
      }).pipe(
        setAspects({
          client,
          replaceAspects: false,
        }),
      ),
    )

    expect(transactions).toEqual({})
  })

  it('always sets aspects for newly created assets', async () => {
    const {client, transactions} = createMockClient()

    await lastValueFrom(
      of<AssetWithAspects>({
        aspects: {
          metadata: {
            artist: 'Lorde',
          },
        },
        assetIds: ['a', 'drafts.a'],
        isExistingAsset: false,
        originalFilename: 'a.jpg',
        sha1Hash: 'hash',
      }).pipe(
        setAspects({
          client,
          replaceAspects: false,
        }),
      ),
    )

    const transactionIds = Object.keys(transactions)

    expect(transactionIds.length).toEqual(1)

    expect(Object.values(transactions)[0]).toMatchInlineSnapshot(`
      [
        {
          "documentId": "a",
          "operation": {
            "set": {
              "aspects": {
                "metadata": {
                  "artist": "Lorde",
                },
              },
            },
          },
        },
        {
          "documentId": "drafts.a",
          "operation": {
            "set": {
              "aspects": {
                "metadata": {
                  "artist": "Lorde",
                },
              },
            },
          },
        },
      ]
    `)
  })

  it('performs no mutations for existing assets if `replaceAspects` is not `true`', async () => {
    const {client, transactions} = createMockClient()

    await lastValueFrom(
      of<AssetWithAspects>({
        aspects: {
          metadata: {
            artist: 'Lorde',
          },
        },
        assetIds: ['a', 'drafts.a'],
        isExistingAsset: true,
        originalFilename: 'a.jpg',
        sha1Hash: 'hash',
      }).pipe(
        setAspects({
          client,
          replaceAspects: false,
        }),
      ),
    )

    expect(transactions).toEqual({})
  })

  it('sets aspects for existing assets if `replaceAspects` is `true`', async () => {
    const {client, transactions} = createMockClient()

    await lastValueFrom(
      of<AssetWithAspects>({
        aspects: {
          metadata: {
            artist: 'Lorde',
          },
        },
        assetIds: ['a', 'drafts.a'],
        isExistingAsset: true,
        originalFilename: 'a.jpg',
        sha1Hash: 'hash',
      }).pipe(
        setAspects({
          client,
          replaceAspects: true,
        }),
      ),
    )

    const transactionIds = Object.keys(transactions)

    expect(transactionIds.length).toEqual(1)

    expect(Object.values(transactions)[0]).toMatchInlineSnapshot(`
      [
        {
          "documentId": "a",
          "operation": {
            "set": {
              "aspects": {
                "metadata": {
                  "artist": "Lorde",
                },
              },
            },
          },
        },
        {
          "documentId": "drafts.a",
          "operation": {
            "set": {
              "aspects": {
                "metadata": {
                  "artist": "Lorde",
                },
              },
            },
          },
        },
      ]
    `)
  })
})
