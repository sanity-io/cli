import path from 'node:path'

import {exitCodes} from '@sanity/cli-core'
import {beforeEach, describe, expect, test, vi} from 'vitest'

import {
  assertDirectResourceWriteAllowed,
  assertNoResourceDiscoveryInClassicMode,
  getClassicModeFix,
  resolveBlueprintMode,
  resolveStudioBlueprintMode,
} from '../blueprintMode.js'

const {findBlueprintStudio, hasBlueprintConfig, tryFindStudioConfigPath, usesResourceDiscovery} =
  vi.hoisted(() => ({
    findBlueprintStudio: vi.fn(),
    hasBlueprintConfig: vi.fn(),
    tryFindStudioConfigPath: vi.fn(),
    usesResourceDiscovery: vi.fn(),
  }))
vi.mock('../../../util/checkoutBlueprint.js', () => ({hasBlueprintConfig}))
vi.mock('../../../util/blueprintStudio.js', () => ({findBlueprintStudio}))
vi.mock('../../../server/resourceBindings.js', () => ({usesResourceDiscovery}))
vi.mock('@sanity/cli-core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sanity/cli-core')>()),
  tryFindStudioConfigPath,
}))

const STUDIO = {
  autoUpdates: {enabled: true},
  name: 'studio',
  root: 'studio',
  slug: 'studio',
  title: 'Studio',
  type: 'sanity.studio',
}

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

describe('resolveStudioBlueprintMode', () => {
  const warn = vi.fn()

  beforeEach(() => {
    hasBlueprintConfig.mockReset().mockReturnValue(true)
    tryFindStudioConfigPath.mockReset().mockResolvedValue('/repo/studio/sanity.config.ts')
    findBlueprintStudio
      .mockReset()
      .mockResolvedValue({blueprintPath: '/repo/sanity.blueprint.ts', studio: STUDIO})
  })

  test('uses Blueprints mode for a studio the blueprint declares', async () => {
    await expect(
      resolveStudioBlueprintMode(undefined, '/repo/studio', warn),
    ).resolves.toMatchObject({mode: 'blueprints', reason: 'declared'})
    expect(findBlueprintStudio).toHaveBeenCalledWith('/repo/studio', warn)
  })

  test('uses classic mode outside a Blueprint, without reading anything', async () => {
    hasBlueprintConfig.mockReturnValue(false)

    await expect(
      resolveStudioBlueprintMode(undefined, '/repo/studio', warn),
    ).resolves.toStrictEqual({mode: 'classic', reason: 'no-blueprint'})
    expect(findBlueprintStudio).not.toHaveBeenCalled()
  })

  test('uses classic mode with --no-blueprints', async () => {
    await expect(resolveStudioBlueprintMode(false, '/repo/studio', warn)).resolves.toStrictEqual({
      mode: 'classic',
      reason: 'opted-out',
    })
  })

  test('uses classic mode for a project without sanity.config, such as an app', async () => {
    tryFindStudioConfigPath.mockResolvedValue(undefined)

    await expect(resolveStudioBlueprintMode(undefined, '/repo/app', warn)).resolves.toStrictEqual({
      mode: 'classic',
      reason: 'not-a-studio',
    })
    expect(findBlueprintStudio).not.toHaveBeenCalled()
  })

  test('uses classic mode for a studio the blueprint does not declare', async () => {
    findBlueprintStudio.mockResolvedValue({
      blueprintPath: '/repo/sanity.blueprint.ts',
      studio: undefined,
    })

    await expect(
      resolveStudioBlueprintMode(undefined, '/repo/studio', warn),
    ).resolves.toMatchObject({mode: 'classic', reason: 'not-declared'})
  })
})

describe('getClassicModeFix', () => {
  test('tells an undeclared studio how to declare it', () => {
    const blueprintPath = path.join(path.resolve('/repo'), 'sanity.blueprint.ts')
    const workDir = path.join(path.resolve('/repo'), 'studios', 'blog')

    expect(
      getClassicModeFix(
        {blueprint: {blueprintPath, studio: undefined}, mode: 'classic', reason: 'not-declared'},
        workDir,
      ),
    ).toBe(
      `Declare this studio in ${blueprintPath} with \`defineStudio({root: '${path.join('studios', 'blog')}'})\`, then rerun.`,
    )
  })

  test('tells an opted-out studio to drop --no-blueprints', () => {
    expect(getClassicModeFix({mode: 'classic', reason: 'opted-out'}, '/repo/studio')).toBe(
      'Rerun without `--no-blueprints`.',
    )
  })
})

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
