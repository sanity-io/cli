import {NotFoundError} from '@sanity/cli-core/errors'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {getCliConfigOrBlueprintDefault} from '../blueprintCliConfig.js'
import {hasBlueprintConfig} from '../checkoutBlueprint.js'

vi.mock('../checkoutBlueprint.js', () => ({hasBlueprintConfig: vi.fn()}))

const missing = () =>
  Promise.reject(new NotFoundError('No CLI config found at /studio/sanity.cli.(ts|js)'))

afterEach(() => {
  vi.resetAllMocks()
})

describe('getCliConfigOrBlueprintDefault', () => {
  test('returns the CLI config when there is one', async () => {
    const config = {api: {projectId: 'abc123'}}

    await expect(
      getCliConfigOrBlueprintDefault(() => Promise.resolve(config), '/studio'),
    ).resolves.toBe(config)
    expect(hasBlueprintConfig).not.toHaveBeenCalled()
  })

  test('uses an empty config when sanity.cli is missing inside a Blueprint', async () => {
    vi.mocked(hasBlueprintConfig).mockReturnValue(true)

    await expect(getCliConfigOrBlueprintDefault(missing, '/studio')).resolves.toStrictEqual({})
    expect(hasBlueprintConfig).toHaveBeenCalledWith('/studio')
  })

  test('still requires sanity.cli outside a Blueprint', async () => {
    vi.mocked(hasBlueprintConfig).mockReturnValue(false)

    await expect(getCliConfigOrBlueprintDefault(missing, '/studio')).rejects.toThrow(
      'No CLI config found',
    )
  })

  test('passes other config errors through', async () => {
    vi.mocked(hasBlueprintConfig).mockReturnValue(true)

    await expect(
      getCliConfigOrBlueprintDefault(
        () => Promise.reject(new SyntaxError('Unexpected token')),
        '/studio',
      ),
    ).rejects.toThrow('Unexpected token')
  })
})
