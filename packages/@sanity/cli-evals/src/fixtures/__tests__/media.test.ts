import {expect, test, vi} from 'vitest'

import {withMediaCleanup} from '../media.js'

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
