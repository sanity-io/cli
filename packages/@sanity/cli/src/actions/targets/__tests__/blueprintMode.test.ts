import {exitCodes} from '@sanity/cli-core'
import {expect, test, vi} from 'vitest'

import {
  assertDirectResourceWriteAllowed,
  assertNoResourceDiscoveryInClassicMode,
  resolveBlueprintMode,
  resolveStudioBlueprintMode,
} from '../blueprintMode.js'

const {hasBlueprintConfig, usesResourceDiscovery} = vi.hoisted(() => ({
  hasBlueprintConfig: vi.fn(),
  usesResourceDiscovery: vi.fn(),
}))
vi.mock('../../../util/checkoutBlueprint.js', () => ({hasBlueprintConfig}))
vi.mock('../../../server/resourceBindings.js', () => ({usesResourceDiscovery}))

test.each([
  {flag: undefined, hasConfig: true, mode: 'classic', scans: 0},
  {flag: false, hasConfig: true, mode: 'classic', scans: 0},
  {flag: true, hasConfig: false, mode: 'classic', scans: 1},
  {flag: true, hasConfig: true, mode: 'blueprints', scans: 1},
])('resolves $mode with opt-in $flag and config $hasConfig', ({flag, hasConfig, mode, scans}) => {
  hasBlueprintConfig.mockReset()
  hasBlueprintConfig.mockReturnValue(hasConfig)

  expect(resolveBlueprintMode(flag)).toBe(mode)
  expect(hasBlueprintConfig).toHaveBeenCalledTimes(scans)
})

test('stops a direct write in Blueprint mode and explains how to retry', () => {
  const write = vi.fn()
  const runWrite = () => {
    assertDirectResourceWriteAllowed('blueprints')
    write()
  }

  expect(runWrite).toThrow(
    expect.objectContaining({
      message:
        'Blueprints mode is active. To change this resource directly, rerun the command with `--no-blueprints`.',
      oclif: {exit: exitCodes.USAGE_ERROR},
    }),
  )
  expect(write).not.toHaveBeenCalled()
})

test('allows a direct write in Classic mode', () => {
  expect(() => assertDirectResourceWriteAllowed('classic')).not.toThrow()
})

test.each([
  {flag: undefined, hasConfig: true, mode: 'blueprints'},
  {flag: true, hasConfig: true, mode: 'blueprints'},
  {flag: false, hasConfig: true, mode: 'classic'},
  {flag: undefined, hasConfig: false, mode: 'classic'},
])(
  'studio commands resolve $mode by default with flag $flag and config $hasConfig',
  ({flag, hasConfig, mode}) => {
    hasBlueprintConfig.mockReset()
    hasBlueprintConfig.mockReturnValue(hasConfig)

    expect(resolveStudioBlueprintMode(flag, '/repo/studio')).toBe(mode)
  },
)

test('classic mode stops a project inside a Blueprint that uses discovery', async () => {
  hasBlueprintConfig.mockReset().mockReturnValue(true)
  usesResourceDiscovery.mockReset().mockResolvedValue(true)

  await expect(
    assertNoResourceDiscoveryInClassicMode('/repo/studio', 'Rerun without `--no-blueprints`.'),
  ).rejects.toThrow(
    expect.objectContaining({
      message:
        'This project uses `@sanity/blueprints/discovery`, which only works with its Blueprint. Rerun without `--no-blueprints`.',
      oclif: expect.objectContaining({exit: exitCodes.USAGE_ERROR}),
    }),
  )
  expect(usesResourceDiscovery).toHaveBeenCalledWith('/repo/studio')
})

test('classic mode never scans a project outside a Blueprint', async () => {
  hasBlueprintConfig.mockReset().mockReturnValue(false)
  usesResourceDiscovery.mockReset()

  await expect(
    assertNoResourceDiscoveryInClassicMode('/repo/studio', 'fix'),
  ).resolves.toBeUndefined()
  expect(usesResourceDiscovery).not.toHaveBeenCalled()
})

test('classic mode lets a project inside a Blueprint that does not use discovery through', async () => {
  hasBlueprintConfig.mockReset().mockReturnValue(true)
  usesResourceDiscovery.mockReset().mockResolvedValue(false)

  await expect(
    assertNoResourceDiscoveryInClassicMode('/repo/studio', 'fix'),
  ).resolves.toBeUndefined()
})
