import {NotFoundError} from '@sanity/cli-core/errors'
import {describe, expect, test} from 'vitest'

import {getCliConfigOrBlueprintDefault} from '../blueprintCliConfig.js'

const missing = () =>
  Promise.reject(new NotFoundError('No CLI config found at /studio/sanity.cli.(ts|js)'))

describe('getCliConfigOrBlueprintDefault', () => {
  test('returns the CLI config when there is one', async () => {
    const config = {api: {projectId: 'abc123'}}

    await expect(getCliConfigOrBlueprintDefault(() => Promise.resolve(config))).resolves.toBe(
      config,
    )
  })

  test('uses an empty config when sanity.cli is missing', async () => {
    await expect(getCliConfigOrBlueprintDefault(missing)).resolves.toStrictEqual({})
  })

  test('passes other config errors through', async () => {
    await expect(
      getCliConfigOrBlueprintDefault(() => Promise.reject(new SyntaxError('Unexpected token'))),
    ).rejects.toThrow('Unexpected token')
  })
})
