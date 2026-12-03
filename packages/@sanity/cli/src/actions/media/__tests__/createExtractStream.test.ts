import {Readable} from 'node:stream'
import {finished, pipeline} from 'node:stream/promises'

import {afterEach, describe, expect, test, vi} from 'vitest'

import {createExtractStream} from '../createExtractStream.js'

const mockExtract = vi.hoisted(() => vi.fn())

// Readable iterators can coalesce buffered writes, so assert on the prefix
// rather than exact chunk boundaries. Several padding chunks keep input
// queued behind backpressure after tar stops reading.
const padding = () => Array.from({length: 8}, () => Buffer.alloc(32 * 1024))

vi.mock('tar', () => ({x: mockExtract}))

interface ExtractOptions {
  input: AsyncIterable<Buffer>
}

describe('createExtractStream', () => {
  afterEach(() => {
    vi.resetAllMocks()
  })

  test('finishes only after extraction completes', async () => {
    const extraction = Promise.withResolvers<void>()
    const chunks: Buffer[] = []
    mockExtract.mockImplementation(async ({input}: ExtractOptions) => {
      for await (const chunk of input) chunks.push(chunk)
      await extraction.promise
    })
    const writable = createExtractStream('/output')
    const completion = finished(writable)
    const data = Buffer.from('archive data')

    try {
      writable.end(data)
      await new Promise((resolve) => setImmediate(resolve))

      expect(Buffer.concat(chunks)).toEqual(data)
      expect(writable.writableFinished).toBe(false)
    } finally {
      extraction.resolve()
      await completion
    }
  })

  test('drains remaining input after extraction stops reading', async () => {
    const header = Buffer.from('archive header')
    mockExtract.mockImplementation(async ({input}: ExtractOptions) => {
      // Let upstream fill the buffer before reading, as a slow consumer would.
      await new Promise((resolve) => setImmediate(resolve))
      for await (const chunk of input) {
        expect(chunk.subarray(0, header.length)).toEqual(header)
        break
      }
    })
    const source = Readable.from([header, ...padding()])

    await pipeline(source, createExtractStream('/output'))

    expect(source.readableEnded).toBe(true)
  })

  test('rejects with the extraction error after tar returns its input iterator', async () => {
    const error = new Error('ENOTDIR: cannot extract into the destination')
    const data = Buffer.from('archive data')
    mockExtract.mockImplementation(async ({input}: ExtractOptions) => {
      await new Promise((resolve) => setImmediate(resolve))
      for await (const chunk of input) {
        expect(chunk.subarray(0, data.length)).toEqual(data)
        break
      }
      throw error
    })

    await expect(
      pipeline(Readable.from([data, ...padding()]), createExtractStream('/output')),
    ).rejects.toBe(error)
  })

  test('rejects when extraction fails before reading any input', async () => {
    const error = new Error('cannot start extraction')
    mockExtract.mockRejectedValue(error)

    await expect(
      pipeline(Readable.from([Buffer.from('archive data')]), createExtractStream('/output')),
    ).rejects.toBe(error)
  })

  test('propagates upstream errors while extraction is reading', async () => {
    const error = new Error('source read failed')
    mockExtract.mockImplementation(async ({input}: ExtractOptions) => {
      for await (const chunk of input) expect(chunk).toBeInstanceOf(Buffer)
    })
    const source = Readable.from(
      (async function* () {
        yield Buffer.from('archive data')
        throw error
      })(),
    )

    await expect(pipeline(source, createExtractStream('/output'))).rejects.toBe(error)
  })
})
