import {exitCodes} from '@sanity/cli-core'
import {expect, test, vi} from 'vitest'

import {assertDirectResourceWriteAllowed, resolveBlueprintMode} from '../blueprintMode.js'

const {hasBlueprintConfig} = vi.hoisted(() => ({hasBlueprintConfig: vi.fn()}))
vi.mock('../../../util/checkoutBlueprint.js', () => ({hasBlueprintConfig}))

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
        'Blueprint mode is active. To change this resource directly, rerun the command with `--without-blueprints`.',
      oclif: {exit: exitCodes.USAGE_ERROR},
    }),
  )
  expect(write).not.toHaveBeenCalled()
})

test('allows a direct write in Classic mode', () => {
  expect(() => assertDirectResourceWriteAllowed('classic')).not.toThrow()
})
