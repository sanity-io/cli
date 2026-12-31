import path from 'node:path'

import {exitCodes, ProjectRootNotFoundError} from '@sanity/cli-core'
import {NotFoundError} from '@sanity/cli-core/errors'
import {beforeEach, describe, expect, test, vi} from 'vitest'

import {
  assertDirectResourceWriteAllowed,
  assertNoResourceDiscoveryInClassicMode,
  getClassicModeFix,
  getStudioCommandWorkDir,
  resolveBlueprintMode,
  resolveStudioBlueprintMode,
  resolveStudioCommandConfig,
} from '../blueprintMode.js'

const {
  findBlueprintStudio,
  findCheckoutBlueprintFile,
  hasBlueprintConfig,
  hasBlueprintConfigOutsideProject,
  tryFindStudioConfigPath,
  usesResourceDiscovery,
} = vi.hoisted(() => ({
  findBlueprintStudio: vi.fn(),
  findCheckoutBlueprintFile: vi.fn(),
  hasBlueprintConfig: vi.fn(),
  hasBlueprintConfigOutsideProject: vi.fn(),
  tryFindStudioConfigPath: vi.fn(),
  usesResourceDiscovery: vi.fn(),
}))
vi.mock('../../../util/checkoutBlueprint.js', () => ({
  findCheckoutBlueprintFile,
  hasBlueprintConfig,
  hasBlueprintConfigOutsideProject,
}))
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
  {flag: true, hasConfig: true, mode: 'blueprints', scans: 1},
])('resolves $mode with opt-in $flag and config $hasConfig', ({flag, hasConfig, mode, scans}) => {
  hasBlueprintConfig.mockReset()
  hasBlueprintConfig.mockReturnValue(hasConfig)

  expect(resolveBlueprintMode(flag)).toBe(mode)
  expect(hasBlueprintConfig).toHaveBeenCalledTimes(scans)
})

test('rejects Blueprint targeting when there is no local or embedded Blueprint', () => {
  hasBlueprintConfig.mockReturnValue(false)

  expect(() => resolveBlueprintMode(true)).toThrow(
    expect.objectContaining({
      message: expect.stringContaining('No Blueprint found.'),
      oclif: {exit: exitCodes.USAGE_ERROR},
    }),
  )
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
        'Blueprints mode is active. This operation uses Classic mode. To change this resource directly, rerun with `--no-blueprints`.',
      oclif: {exit: exitCodes.USAGE_ERROR},
    }),
  )
  expect(write).not.toHaveBeenCalled()
})

test('allows a direct write in Classic mode', () => {
  expect(() => assertDirectResourceWriteAllowed('classic')).not.toThrow()
})

test('points to Studio and app directories when run from a Blueprint without a local project', async () => {
  findCheckoutBlueprintFile.mockReturnValueOnce('/repo/sanity.blueprint.ts')
  const error = new ProjectRootNotFoundError('No project root found')

  await expect(
    getStudioCommandWorkDir({getProjectRoot: () => Promise.reject(error)}),
  ).rejects.toMatchObject({
    cause: error,
    code: 'PROJECT_ROOT_NOT_FOUND',
    message: expect.stringMatching(/sanity\.config.*sanity\.cli/),
  })
})

describe('resolveStudioBlueprintMode', () => {
  beforeEach(() => {
    hasBlueprintConfig.mockReset().mockReturnValue(true)
    tryFindStudioConfigPath.mockReset().mockResolvedValue('/repo/studio/sanity.config.ts')
    findBlueprintStudio.mockReset().mockResolvedValue({
      blueprintPath: '/repo/sanity.blueprint.ts',
      status: 'loaded',
      studio: STUDIO,
    })
  })

  test('uses Blueprints mode for a studio the blueprint declares', async () => {
    await expect(resolveStudioBlueprintMode(undefined, '/repo/studio')).resolves.toMatchObject({
      mode: 'blueprints',
      reason: 'declared',
    })
    expect(findBlueprintStudio).toHaveBeenCalledWith('/repo/studio', undefined, undefined)
  })

  test('uses classic mode outside a Blueprint, without reading anything', async () => {
    hasBlueprintConfig.mockReturnValue(false)

    await expect(resolveStudioBlueprintMode(undefined, '/repo/studio')).resolves.toStrictEqual({
      mode: 'classic',
      reason: 'no-blueprint',
    })
    expect(findBlueprintStudio).not.toHaveBeenCalled()
  })

  test('uses classic mode with --no-blueprints', async () => {
    await expect(resolveStudioBlueprintMode(false, '/repo/studio')).resolves.toStrictEqual({
      mode: 'classic',
      reason: 'opted-out',
    })
  })

  test('uses classic mode for a project without sanity.config, such as an app', async () => {
    tryFindStudioConfigPath.mockResolvedValue(undefined)

    await expect(resolveStudioBlueprintMode(undefined, '/repo/app')).resolves.toStrictEqual({
      mode: 'classic',
      reason: 'not-a-studio',
    })
    expect(findBlueprintStudio).not.toHaveBeenCalled()
  })

  test('uses classic mode for a studio the blueprint does not declare', async () => {
    findBlueprintStudio.mockResolvedValue({
      blueprintPath: '/repo/sanity.blueprint.ts',
      status: 'loaded',
      studio: undefined,
    })

    await expect(resolveStudioBlueprintMode(undefined, '/repo/studio')).resolves.toStrictEqual({
      blueprintPath: '/repo/sanity.blueprint.ts',
      mode: 'classic',
      reason: 'not-declared',
    })
  })

  test('uses classic mode when only a Stack link exists, without a blueprint file', async () => {
    findBlueprintStudio.mockResolvedValue({status: 'missing'})

    await expect(resolveStudioBlueprintMode(undefined, '/repo/studio')).resolves.toStrictEqual({
      mode: 'classic',
      reason: 'no-blueprint-file',
    })
  })

  test('uses classic mode when the blueprint file cannot be loaded', async () => {
    findBlueprintStudio.mockResolvedValue({
      blueprintPath: '/repo/sanity.blueprint.ts',
      error: 'Unexpected token',
      status: 'unreadable',
    })

    await expect(resolveStudioBlueprintMode(undefined, '/repo/studio')).resolves.toStrictEqual({
      blueprintPath: '/repo/sanity.blueprint.ts',
      error: 'Unexpected token',
      mode: 'classic',
      reason: 'blueprint-unreadable',
    })
  })
})

describe('getClassicModeFix', () => {
  test('tells an undeclared studio how to declare it', () => {
    const blueprintPath = path.join(path.resolve('/repo'), 'sanity.blueprint.ts')
    const workDir = path.join(path.resolve('/repo'), 'studios', 'blog')

    expect(
      getClassicModeFix({blueprintPath, mode: 'classic', reason: 'not-declared'}, workDir),
    ).toBe(
      `Declare this Studio in ${blueprintPath} with \`defineStudio({root: '${path.join('studios', 'blog')}'})\`, then rerun.`,
    )
  })

  test('tells an opted-out studio how to turn Blueprints back on', () => {
    expect(getClassicModeFix({mode: 'classic', reason: 'opted-out'}, '/repo/studio')).toBe(
      'Rerun without `--no-blueprints`. If `SANITY_CLI_BLUEPRINTS_ENABLED` is false, unset it.',
    )
  })

  test('tells a studio with only a Stack link to add a blueprint file', () => {
    expect(getClassicModeFix({mode: 'classic', reason: 'no-blueprint-file'}, '/repo/studio')).toBe(
      'Add a Blueprint file that declares this Studio with `defineStudio` and sets its `root` to this directory, then rerun.',
    )
  })

  test('tells a studio with an unreadable blueprint to fix it', () => {
    expect(
      getClassicModeFix(
        {
          blueprintPath: '/repo/sanity.blueprint.ts',
          error: 'Unexpected token',
          mode: 'classic',
          reason: 'blueprint-unreadable',
        },
        '/repo/studio',
      ),
    ).toBe(
      'Fix /repo/sanity.blueprint.ts so it loads, then rerun. Loading it failed: Unexpected token',
    )
  })
})

test.each([undefined, '/repo/studio/custom.config.ts'])(
  'classic mode stops a project inside a Blueprint that uses discovery (config path: %s)',
  async (configPath) => {
    hasBlueprintConfig.mockReset().mockReturnValue(true)
    usesResourceDiscovery.mockReset().mockResolvedValue(true)

    await expect(
      assertNoResourceDiscoveryInClassicMode(
        '/repo/studio',
        'Rerun without `--no-blueprints`.',
        configPath,
      ),
    ).rejects.toThrow(
      expect.objectContaining({
        message:
          'This project uses `@sanity/blueprints/discovery`, which only works with its Blueprint. Rerun without `--no-blueprints`.',
        oclif: expect.objectContaining({exit: exitCodes.USAGE_ERROR}),
      }),
    )
    expect(usesResourceDiscovery).toHaveBeenCalledExactlyOnceWith('/repo/studio', configPath)
  },
)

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

const missingCliConfig = () =>
  Promise.reject(new NotFoundError('No CLI config found at /repo/studio/sanity.cli.(ts|js)'))

describe('resolveStudioCommandConfig', () => {
  const warn = vi.fn()

  beforeEach(() => {
    warn.mockReset()
    hasBlueprintConfig.mockReset().mockReturnValue(true)
    hasBlueprintConfigOutsideProject.mockReset().mockReturnValue(false)
    tryFindStudioConfigPath.mockReset().mockResolvedValue('/repo/studio/sanity.config.ts')
    findBlueprintStudio.mockReset().mockResolvedValue({
      blueprintPath: '/repo/sanity.blueprint.ts',
      status: 'loaded',
      studio: STUDIO,
    })
    usesResourceDiscovery.mockReset().mockResolvedValue(false)
  })

  test('warns when explicitly requested Blueprint mode falls back outside a Blueprint', async () => {
    hasBlueprintConfig.mockReturnValue(false)

    await expect(
      resolveStudioCommandConfig({
        blueprints: true,
        loadCliConfig: async () => ({}),
        warn,
        workDir: '/repo/studio',
      }),
    ).resolves.toStrictEqual({cliConfig: {}, mode: 'classic'})
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      'Running in Classic mode. Blueprints mode requires a Blueprint in the Studio project or its enclosing Git checkout.',
    )
    expect(findBlueprintStudio).not.toHaveBeenCalled()
  })

  test('uses Blueprints mode and the defineStudio settings without sanity.cli for a declared studio', async () => {
    await expect(
      resolveStudioCommandConfig({
        blueprints: undefined,
        loadCliConfig: missingCliConfig,
        warn,
        workDir: '/repo/studio',
      }),
    ).resolves.toStrictEqual({
      blueprintDirectory: path.dirname('/repo/sanity.blueprint.ts'),
      cliConfig: {deployment: {autoUpdates: true}},
      mode: 'blueprints',
      studio: STUDIO,
    })
    expect(usesResourceDiscovery).not.toHaveBeenCalled()
  })

  test('still requires sanity.cli for an undeclared studio, and says how to use the Blueprint', async () => {
    findBlueprintStudio.mockResolvedValue({
      blueprintPath: '/repo/sanity.blueprint.ts',
      status: 'loaded',
      studio: undefined,
    })

    const result = resolveStudioCommandConfig({
      blueprints: undefined,
      loadCliConfig: missingCliConfig,
      warn,
      workDir: '/repo/studio',
    })

    await expect(result).rejects.toThrow(
      /No CLI config found[\s\S]*Classic mode needs a `sanity\.cli\.\*`\. To use the Blueprint instead: Declare this Studio in \/repo\/sanity\.blueprint\.ts/,
    )
    expect(warn).not.toHaveBeenCalled()
  })

  test('says nothing about an unreadable blueprint that nothing depends on', async () => {
    findBlueprintStudio.mockResolvedValue({
      blueprintPath: '/repo/sanity.blueprint.ts',
      error: 'Unexpected token',
      status: 'unreadable',
    })
    const cliConfig = {api: {projectId: 'abc123'}}

    await expect(
      resolveStudioCommandConfig({
        blueprints: undefined,
        loadCliConfig: () => Promise.resolve(cliConfig),
        warn,
        workDir: '/repo/studio',
      }),
    ).resolves.toStrictEqual({cliConfig, mode: 'classic'})
    expect(warn).not.toHaveBeenCalled()
  })

  test('warns when --blueprints asked for Blueprints mode for an undeclared studio', async () => {
    findBlueprintStudio.mockResolvedValue({
      blueprintPath: '/repo/sanity.blueprint.ts',
      status: 'loaded',
      studio: undefined,
    })

    await expect(
      resolveStudioCommandConfig({
        blueprints: true,
        loadCliConfig: () => Promise.resolve({}),
        warn,
        workDir: '/repo/studio',
      }),
    ).resolves.toStrictEqual({cliConfig: {}, mode: 'classic'})
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(
        /^Blueprints mode isn't available, so Classic mode is used\. Declare this Studio in \/repo\/sanity\.blueprint\.ts/,
      ),
    )
  })

  test('warns when --blueprints asked for Blueprints mode for a project that is not a studio', async () => {
    tryFindStudioConfigPath.mockResolvedValue(undefined)

    await expect(
      resolveStudioCommandConfig({
        blueprints: true,
        loadCliConfig: () => Promise.resolve({}),
        warn,
        workDir: '/repo/app',
      }),
    ).resolves.toStrictEqual({cliConfig: {}, mode: 'classic'})
    expect(warn).toHaveBeenCalledWith(
      'Blueprints mode only applies to Sanity Studio projects with a `sanity.config.*`, so Classic mode is used.',
    )
  })

  test('explains that Blueprints mode requires a Studio when an app has a parent Blueprint', async () => {
    hasBlueprintConfig.mockReturnValue(false)
    hasBlueprintConfigOutsideProject.mockReturnValue(true)
    tryFindStudioConfigPath.mockResolvedValue(undefined)

    await expect(
      resolveStudioCommandConfig({
        blueprints: true,
        loadCliConfig: () => Promise.resolve({}),
        warn,
        workDir: '/repo/app',
      }),
    ).resolves.toStrictEqual({cliConfig: {}, mode: 'classic'})
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      'Blueprints mode only applies to Sanity Studio projects with a `sanity.config.*`, so Classic mode is used.',
    )
    expect(usesResourceDiscovery).not.toHaveBeenCalled()
  })

  test('loads sanity.cli outside a Blueprint without scanning for discovery', async () => {
    hasBlueprintConfig.mockReturnValue(false)
    const cliConfig = {api: {projectId: 'abc123'}}

    await expect(
      resolveStudioCommandConfig({
        blueprints: undefined,
        loadCliConfig: () => Promise.resolve(cliConfig),
        warn,
        workDir: '/repo/studio',
      }),
    ).resolves.toStrictEqual({cliConfig, mode: 'classic'})
    expect(usesResourceDiscovery).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
  })

  test.each([undefined, true])(
    'warns about a parent Blueprint outside the project with blueprints set to %s',
    async (blueprints) => {
      hasBlueprintConfig.mockReturnValue(false)
      hasBlueprintConfigOutsideProject.mockReturnValue(true)
      const cliConfig = {api: {projectId: 'abc123'}}

      await expect(
        resolveStudioCommandConfig({
          blueprints,
          loadCliConfig: () => Promise.resolve(cliConfig),
          warn,
          workDir: '/repo/studio',
        }),
      ).resolves.toStrictEqual({cliConfig, mode: 'classic'})
      expect(warn).toHaveBeenCalledWith(
        'Running in Classic mode. A parent Blueprint is outside this project. Include the Git checkout to use Blueprints mode.',
      )
      expect(findBlueprintStudio).not.toHaveBeenCalled()
    },
  )

  test.each([undefined, true, false])(
    'stops before loading a Studio that needs an excluded Blueprint with blueprints set to %s',
    async (blueprints) => {
      hasBlueprintConfig.mockReturnValue(false)
      hasBlueprintConfigOutsideProject.mockReturnValue(true)
      usesResourceDiscovery.mockResolvedValue(true)
      const loadCliConfig = vi.fn()

      await expect(
        resolveStudioCommandConfig({blueprints, loadCliConfig, warn, workDir: '/repo/studio'}),
      ).rejects.toThrow(
        expect.objectContaining({
          message:
            'This project uses `@sanity/blueprints/discovery`, which only works with its Blueprint. Include the Git checkout to use Blueprints mode.',
          oclif: {exit: exitCodes.USAGE_ERROR},
        }),
      )
      expect(loadCliConfig).not.toHaveBeenCalled()
      expect(findBlueprintStudio).not.toHaveBeenCalled()
      expect(warn).not.toHaveBeenCalled()
    },
  )

  test('skips the parent Blueprint warning when the Studio opted out', async () => {
    hasBlueprintConfig.mockReturnValue(false)
    hasBlueprintConfigOutsideProject.mockReturnValue(true)

    await expect(
      resolveStudioCommandConfig({
        blueprints: false,
        loadCliConfig: () => Promise.resolve({}),
        warn,
        workDir: '/repo/studio',
      }),
    ).resolves.toStrictEqual({cliConfig: {}, mode: 'classic'})
    expect(warn).not.toHaveBeenCalled()
  })

  test('stops a studio that uses discovery with --no-blueprints before loading sanity.cli', async () => {
    usesResourceDiscovery.mockResolvedValue(true)
    const loadCliConfig = vi.fn()

    await expect(
      resolveStudioCommandConfig({blueprints: false, loadCliConfig, warn, workDir: '/repo/studio'}),
    ).rejects.toThrow('Rerun without `--no-blueprints`.')
    expect(loadCliConfig).not.toHaveBeenCalled()
  })

  test('tells an undeclared studio that uses discovery to declare it', async () => {
    findBlueprintStudio.mockResolvedValue({
      blueprintPath: '/repo/sanity.blueprint.ts',
      status: 'loaded',
      studio: undefined,
    })
    usesResourceDiscovery.mockResolvedValue(true)

    await expect(
      resolveStudioCommandConfig({
        blueprints: undefined,
        loadCliConfig: () => Promise.resolve({}),
        warn,
        workDir: '/repo/studio',
      }),
    ).rejects.toThrow('Declare this Studio in /repo/sanity.blueprint.ts')
  })
})
