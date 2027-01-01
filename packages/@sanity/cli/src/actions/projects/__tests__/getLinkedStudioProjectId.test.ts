import {getStudioConfig} from '@sanity/cli-core'
import {beforeEach, expect, test, vi} from 'vitest'

import {hasBlueprintConfig} from '../../../util/checkoutBlueprint.js'
import {getLinkedStudioProjectId} from '../getLinkedStudioProjectId.js'

vi.mock('@sanity/cli-core', () => ({
  getStudioConfig: vi.fn(),
  subdebug: () => vi.fn(),
}))
vi.mock(import('../../../util/checkoutBlueprint.js'), () => ({hasBlueprintConfig: vi.fn()}))

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(hasBlueprintConfig).mockReturnValue(true)
})

test('skips the Studio config outside a Blueprint checkout', async () => {
  vi.mocked(hasBlueprintConfig).mockReturnValue(false)

  await expect(getLinkedStudioProjectId('/studio')).resolves.toBeUndefined()
  expect(getStudioConfig).not.toHaveBeenCalled()
})

test('leaves project selection to the caller when the Studio config fails to load', async () => {
  vi.mocked(getStudioConfig).mockRejectedValue(new Error('No Stack is linked'))

  await expect(getLinkedStudioProjectId('/studio')).resolves.toBeUndefined()
})

test('uses the project of the workspace matching the requested dataset', async () => {
  vi.mocked(getStudioConfig).mockResolvedValue([
    {dataset: 'production', projectId: 'abcd1234'},
    {dataset: 'staging', projectId: 'wxyz6789'},
  ])

  await expect(getLinkedStudioProjectId('/studio')).resolves.toBeUndefined()
  await expect(getLinkedStudioProjectId('/studio', 'staging')).resolves.toBe('wxyz6789')
})
