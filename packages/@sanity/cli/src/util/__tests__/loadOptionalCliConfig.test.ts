import {NotFoundError} from '@sanity/cli-core'
import {expect, test, vi} from 'vitest'

import {loadOptionalCliConfig} from '../loadOptionalCliConfig.js'

test('returns the loaded CLI config', async () => {
  const config = {studioHost: 'my-studio'}

  await expect(loadOptionalCliConfig(vi.fn().mockResolvedValue(config))).resolves.toBe(config)
})

test('returns an empty config when the CLI config file is missing', async () => {
  const load = vi.fn().mockRejectedValue(new NotFoundError('CLI config file not found'))

  await expect(loadOptionalCliConfig(load)).resolves.toEqual({})
})

test('rethrows other CLI config errors', async () => {
  const error = new SyntaxError('Invalid CLI config')
  const load = vi.fn().mockRejectedValue(error)

  await expect(loadOptionalCliConfig(load)).rejects.toBe(error)
})
