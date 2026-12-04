import {exitCodes} from '@sanity/cli-core'
import {expect, test, vi} from 'vitest'

import {assertDirectResourceWriteAllowed, resolveBlueprintMode} from '../blueprintMode.js'

test.each([
  {flags: {isBlueprintDirectory: false}, mode: 'classic'},
  {flags: {isBlueprintDirectory: true}, mode: 'classic'},
  {flags: {isBlueprintDirectory: false, 'with-blueprints': true}, mode: 'classic'},
  {flags: {isBlueprintDirectory: true, 'with-blueprints': true}, mode: 'blueprints'},
  {flags: {isBlueprintDirectory: true, 'without-blueprints': true}, mode: 'classic'},
  {
    flags: {isBlueprintDirectory: true, 'with-blueprints': true, 'without-blueprints': true},
    mode: 'classic',
  },
])('resolves $flags to $mode mode', ({flags, mode}) => {
  expect(resolveBlueprintMode(flags)).toBe(mode)
})

test('stops a direct write in Blueprint mode and explains how to retry', () => {
  const mode = resolveBlueprintMode({isBlueprintDirectory: true, 'with-blueprints': true})
  const write = vi.fn()
  const runWrite = () => {
    assertDirectResourceWriteAllowed(mode)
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

test('allows a direct write after an explicit opt-out', () => {
  const mode = resolveBlueprintMode({
    isBlueprintDirectory: true,
    'with-blueprints': true,
    'without-blueprints': true,
  })
  expect(() => assertDirectResourceWriteAllowed(mode)).not.toThrow()
})
