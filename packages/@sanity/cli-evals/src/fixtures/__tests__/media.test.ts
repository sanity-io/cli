import {ClientError} from '@sanity/client'
import {expect, test, vi} from 'vitest'

import {cleanupMediaLibraries, readableMediaLibraries, withMediaCleanup} from '../media.js'

test.each([401, 403])('excludes a competing library that returns HTTP %i', async (statusCode) => {
  const read = vi
    .fn()
    .mockResolvedValueOnce([])
    .mockRejectedValueOnce(
      new ClientError({
        body: {message: 'Access denied'},
        headers: {'content-type': 'application/json'},
        statusCode,
      }),
    )

  await expect(readableMediaLibraries(['readable', 'denied'], read)).resolves.toEqual(['readable'])
})

test('reports other errors while reading competing libraries', async () => {
  const error = new Error('Connection failed')
  const read = vi.fn().mockRejectedValue(error)

  await expect(readableMediaLibraries(['competing'], read)).rejects.toBe(error)
})

test('attempts every library cleanup and reports each failure', async () => {
  const firstFailure = new Error('First delete failed')
  const lastFailure = new Error('Last delete failed')
  const cleanup = vi
    .fn()
    .mockRejectedValueOnce(firstFailure)
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(lastFailure)

  await expect(cleanupMediaLibraries(['first', 'middle', 'last'], cleanup)).rejects.toMatchObject({
    errors: [firstFailure, lastFailure],
  })
  expect(cleanup.mock.calls).toEqual([['first'], ['middle'], ['last']])
})

test('reports both errors when the Media Library eval and cleanup fail', async () => {
  const run = vi.fn().mockRejectedValue(new Error('Export failed'))
  const cleanup = vi.fn().mockRejectedValue(new Error('Delete failed'))

  await expect(withMediaCleanup(run, cleanup)).rejects.toThrow(/Export failed.*Delete failed/)
  expect(cleanup).toHaveBeenCalledOnce()
})

test('fails a successful Media Library eval when cleanup fails', async () => {
  const cleanupError = new Error('Delete failed')
  const cleanup = vi.fn().mockRejectedValue(cleanupError)

  await expect(withMediaCleanup(async () => ({exportedFile: true}), cleanup)).rejects.toBe(
    cleanupError,
  )
})
