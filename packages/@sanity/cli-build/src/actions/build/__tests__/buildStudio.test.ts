import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'

import {type getCliTelemetry} from '@sanity/cli-core/telemetry'
import {type Output} from '@sanity/cli-core/types'
import {DefinedTelemetryTrace} from '@sanity/telemetry'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {type StudioExportUsageData} from '../../../telemetry/build.telemetry.js'
import {
  type BuildOptions,
  buildStudio,
  BuildStudioEventListener,
  EXPORT_USAGE_FILE_NAME,
} from '../buildStudio.js'
import {type ExportUsageCollector} from '../exportUsage/createExportUsageCollector.js'
import {getAutoUpdatesCssUrls, getAutoUpdatesImportMap} from '../getAutoUpdatesImportMap.js'

function buildOptions(
  overrides: Partial<BuildOptions> & Pick<BuildOptions, 'output'>,
  eventListenerOverrides?: Partial<BuildStudioEventListener>,
): BuildOptions {
  return {
    appId: undefined,
    autoUpdatesEnabled: false,
    checkAppId() {},
    async compareDependencyVersions() {
      return {mismatched: [], unresolvedPrerelease: []}
    },
    determineBasePath() {
      return ''
    },
    eventListener: {
      onBuildEnd() {},
      onBuildFail() {},
      onBuildStart() {},
      onCleanOutputDirEnd() {},
      onCleanOutputDirStart() {},
      onIncompatibleDeclaredStyledComponentsVersionRange() {},
      onIncompatibleInstalledStyledComponentsVersionRange() {},
      async onInteractiveNonDefaultOutputDir() {
        return {shouldClean: false}
      },
      onInvalidStyledComponentsVersionRange() {},
      onNoDeclaredStyledComponentsVersion() {},
      onNoInstalledSanityVersion() {},
      onNoInstalledStyledComponentsVersion() {},
      async onPreReleaseInInteractiveAutoUpdate() {},
      onPreReleaseInNonInteractiveAutoUpdate() {},
      async onVersionMismatchInInteractiveAutoUpdate() {
        return {stopBuild: false}
      },
      onVersionMismatchInNonInteractiveAutoUpdate() {},
      ...eventListenerOverrides,
    },
    isApp: false,
    isWorkbenchApp: false,
    minify: true,
    outDir: '/tmp/dist',
    reactCompiler: undefined,
    schemaExtraction: undefined,
    secretScan: undefined,
    sourceMap: true,
    stats: true,
    unattendedMode: false,
    vite: undefined,
    workDir: '/tmp',
    ...overrides,
  }
}

const mockGetStudioEnvironmentVariables = vi.hoisted(() => vi.fn().mockReturnValue({}))
const mockedIsInteractive = vi.hoisted(() => vi.fn())
const mockedBuildStaticFiles = vi.hoisted(() => vi.fn())
const mockGetLocalPackageVersion = vi.hoisted(() => vi.fn())
const mockGetApiPreconnectOrigin = vi.hoisted(() => vi.fn())
const mockReadDeprecatedExports = vi.hoisted(() => vi.fn())
const mockTraces = vi.hoisted(
  () =>
    new Map<
      string,
      {complete: () => void; error: (error: unknown) => void; log: (data: unknown) => void}
    >(),
)

vi.mock(import('../buildStaticFiles.js'), () => ({
  buildStaticFiles: mockedBuildStaticFiles,
}))

vi.mock(import('../checkRequiredDependencies.js'), () => ({
  checkRequiredDependencies: vi.fn().mockResolvedValue({installedSanityVersion: '3.0.0'}),
}))

vi.mock(import('../checkStudioDependencyVersions.js'), () => ({
  checkStudioDependencyVersions: vi.fn().mockResolvedValue(undefined),
}))

vi.mock(import('../getApiPreconnectOrigin.js'), () => ({
  getApiPreconnectOrigin: mockGetApiPreconnectOrigin,
}))

vi.mock(import('../getAutoUpdatesImportMap.js'), () => ({
  getAutoUpdatesCssUrls: vi.fn(),
  getAutoUpdatesImportMap: vi.fn(),
}))

vi.mock(import('../resolveVendorBuildConfig.js'), () => ({
  resolveVendorBuildConfig: vi.fn().mockResolvedValue({
    entries: {},
    namesByChunkName: {},
    specifiersByChunkName: {},
  }),
}))

vi.mock(import('../../../telemetry/build.telemetry.js'), () => ({
  StudioBuildTrace: {name: 'Studio Build Completed'} as DefinedTelemetryTrace<
    {
      outputSize: number
    },
    void
  >,
  StudioExportUsageTrace: {name: 'Studio Export Usage'} as DefinedTelemetryTrace<
    StudioExportUsageData,
    void
  >,
}))

vi.mock(import('../exportUsage/readDeprecatedExports.js'), () => ({
  readDeprecatedExports: mockReadDeprecatedExports,
}))

vi.mock(import('@sanity/cli-core/telemetry'), () => ({
  getCliTelemetry: () =>
    ({
      trace: ({name}: {name: string}) => {
        const trace = {complete: vi.fn(), error: vi.fn(), log: vi.fn(), start: vi.fn()}
        mockTraces.set(name, trace)
        return trace
      },
    }) as unknown as ReturnType<typeof getCliTelemetry>,
}))

vi.mock(import('../getEnvironmentVariables.js'), () => ({
  getStudioEnvironmentVariables: mockGetStudioEnvironmentVariables,
}))

const mockWarnAboutSecretEnvironmentVariables = vi.hoisted(() => vi.fn(() => new Set<string>()))
const mockWarnAboutSecretsInBuildOutput = vi.hoisted(() => vi.fn())

vi.mock(import('../secretScan/scanForSecrets.js'), () => ({
  warnAboutSecretEnvironmentVariables: mockWarnAboutSecretEnvironmentVariables,
  warnAboutSecretsInBuildOutput: mockWarnAboutSecretsInBuildOutput,
}))

vi.mock(import('@sanity/cli-core/package-manager'), () => ({
  getLocalPackageVersion: mockGetLocalPackageVersion,
}))
vi.mock(import('@sanity/cli-core/util'), async (importOriginal) => ({
  isInteractive: mockedIsInteractive,
  isTrueish: (await importOriginal()).isTrueish,
}))

function buildImporting(code: string) {
  mockedBuildStaticFiles.mockImplementation(
    async ({exportUsage}: {exportUsage: ExportUsageCollector}) => {
      exportUsage.add(code, '/studio/sanity.config.ts')
      return {chunks: []}
    },
  )
}

function createMockOutput(): Output {
  return {
    error: vi.fn(),
    log: vi.fn(),
    warn: vi.fn(),
  } as unknown as Output
}

describe('#buildStudio', () => {
  beforeEach(() => {
    mockedBuildStaticFiles.mockResolvedValue({chunks: []})
    mockedIsInteractive.mockReturnValue(true)
    mockGetApiPreconnectOrigin.mockReturnValue(undefined)
    mockReadDeprecatedExports.mockResolvedValue({})
    // Keeps tests that don't use a temporary output dir from writing the export usage file
    vi.stubEnv('DO_NOT_TRACK', '1')
  })

  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllEnvs()
  })

  describe('API preconnect origin', () => {
    const api = {projectId: 'abc123'}

    test('is derived from the CLI config api section for studios', async () => {
      mockGetApiPreconnectOrigin.mockReturnValue('https://abc123.api.sanity.io')

      await buildStudio(buildOptions({api, output: createMockOutput(), unattendedMode: true}))

      expect(mockGetApiPreconnectOrigin).toHaveBeenCalledWith(api)
      expect(mockedBuildStaticFiles).toHaveBeenCalledWith(
        expect.objectContaining({apiPreconnectOrigin: 'https://abc123.api.sanity.io'}),
      )
    })

    test('is left out when the CLI config has no usable project ID', async () => {
      await buildStudio(buildOptions({output: createMockOutput(), unattendedMode: true}))

      expect(mockedBuildStaticFiles).toHaveBeenCalledWith(
        expect.objectContaining({apiPreconnectOrigin: undefined}),
      )
    })

    test('is never derived for apps', async () => {
      mockGetApiPreconnectOrigin.mockReturnValue('https://abc123.api.sanity.io')

      await buildStudio(
        buildOptions({api, isApp: true, output: createMockOutput(), unattendedMode: true}),
      )

      expect(mockedBuildStaticFiles).toHaveBeenCalledWith(
        expect.objectContaining({apiPreconnectOrigin: undefined}),
      )
    })
  })

  test('should handle build errors gracefully', async () => {
    const output = createMockOutput()

    mockedBuildStaticFiles.mockImplementation(() => {
      throw new Error('build static files error')
    })
    const onBuildFail = vi.fn()

    await buildStudio(buildOptions({output, unattendedMode: true}, {onBuildFail}))

    expect(onBuildFail).toHaveBeenCalledWith({
      message: expect.stringContaining('Failed to build Sanity Studio'),
    })
  })

  test('should prompt for directory cleanup with custom output dir and confirm', async () => {
    const output = createMockOutput()

    const onInteractiveNonDefaultOutputDir = vi.fn().mockResolvedValue({shouldClean: true})
    const onCleanOutputDirStart = vi.fn()

    const customDir = 'custom-output'
    await buildStudio(
      buildOptions(
        {outDir: customDir, output},
        {
          onCleanOutputDirStart,
          onInteractiveNonDefaultOutputDir,
        },
      ),
    )

    expect(onInteractiveNonDefaultOutputDir).toHaveBeenCalledWith({
      message: expect.stringContaining('Do you want to delete the existing directory'),
    })
    expect(onCleanOutputDirStart).toHaveBeenCalledWith({message: 'Clean output folder'})
    expect(mockedBuildStaticFiles).toHaveBeenCalled()
  })

  test('should skip cleanup when user declines directory cleanup prompt', async () => {
    const output = createMockOutput()

    const onCleanOutputDirStart = vi.fn()
    const onInteractiveNonDefaultOutputDir = vi.fn().mockResolvedValue({shouldClean: false})

    const customDir = 'custom-output'
    await buildStudio(
      buildOptions(
        {outDir: customDir, output},
        {onCleanOutputDirStart, onInteractiveNonDefaultOutputDir},
      ),
    )

    expect(onCleanOutputDirStart).not.toHaveBeenCalled()
    expect(mockedBuildStaticFiles).toHaveBeenCalled()
  })

  test('should exit when user selects "cancel" for version diff', async () => {
    const output = createMockOutput()

    const onBuildStart = vi.fn()
    const onVersionMismatchInInteractiveAutoUpdate = vi.fn().mockResolvedValue({stopBuild: true})

    await buildStudio(
      buildOptions(
        {
          autoUpdatesEnabled: true,
          compareDependencyVersions: async () => ({
            mismatched: [{installed: '3.0.0', pkg: 'sanity', remote: '3.1.0'}],
            unresolvedPrerelease: [],
          }),
          output,
        },
        {
          onBuildStart,
          onVersionMismatchInInteractiveAutoUpdate,
        },
      ),
    )

    expect(onVersionMismatchInInteractiveAutoUpdate).toHaveBeenCalled()
    expect(onBuildStart).not.toHaveBeenCalled()
  })

  test('should upgrade packages when user selects "upgrade" only', async () => {
    const output = createMockOutput()

    const onVersionMismatchInInteractiveAutoUpdate = vi.fn().mockResolvedValue({stopBuild: true})

    await buildStudio(
      buildOptions(
        {
          autoUpdatesEnabled: true,
          compareDependencyVersions: async () => ({
            mismatched: [{installed: '3.0.0', pkg: 'sanity', remote: '3.1.0'}],
            unresolvedPrerelease: [],
          }),
          output,
        },
        {
          onVersionMismatchInInteractiveAutoUpdate,
        },
      ),
    )

    expect(onVersionMismatchInInteractiveAutoUpdate).toHaveBeenCalled()
    expect(mockedBuildStaticFiles).not.toHaveBeenCalled()
  })

  test('should upgrade and build when user selects "upgrade-and-proceed"', async () => {
    const output = createMockOutput()

    const onVersionMismatchInInteractiveAutoUpdate = vi.fn().mockResolvedValue({stopBuild: false})

    await buildStudio(
      buildOptions(
        {
          autoUpdatesEnabled: true,
          compareDependencyVersions: async () => ({
            mismatched: [{installed: '3.0.0', pkg: 'sanity', remote: '3.1.0'}],
            unresolvedPrerelease: [],
          }),
          output,
        },
        {
          onVersionMismatchInInteractiveAutoUpdate,
        },
      ),
    )

    expect(mockedBuildStaticFiles).toHaveBeenCalled()
  })

  test('should error in unattended mode when prerelease versions are detected', async () => {
    const output = createMockOutput()

    const onPreReleaseInNonInteractiveAutoUpdate = vi.fn()
    const onPreReleaseInInteractiveAutoUpdate = vi.fn()

    await buildStudio(
      buildOptions(
        {
          autoUpdatesEnabled: true,
          compareDependencyVersions: async () => ({
            mismatched: [],
            unresolvedPrerelease: [{pkg: 'sanity', version: '5.11.1-alpha.14'}],
          }),
          output,
          unattendedMode: true,
        },
        {
          onPreReleaseInInteractiveAutoUpdate,
          onPreReleaseInNonInteractiveAutoUpdate,
        },
      ),
    )

    expect(onPreReleaseInNonInteractiveAutoUpdate).toHaveBeenCalledWith({
      message: expect.stringContaining('prerelease versions'),
    })
    expect(onPreReleaseInInteractiveAutoUpdate).not.toHaveBeenCalled()
  })

  test('should exit when user selects "cancel" for prerelease prompt', async () => {
    const output = createMockOutput()

    const onPreReleaseInInteractiveAutoUpdate = vi.fn()

    await buildStudio(
      buildOptions(
        {
          autoUpdatesEnabled: true,
          compareDependencyVersions: async () => ({
            mismatched: [],
            unresolvedPrerelease: [{pkg: 'sanity', version: '5.11.1-alpha.14'}],
          }),
          output,
        },
        {
          onPreReleaseInInteractiveAutoUpdate,
        },
      ),
    )

    expect(onPreReleaseInInteractiveAutoUpdate).toHaveBeenCalled()
  })

  test('should build without auto-updates when user selects "disable-auto-updates" for prerelease', async () => {
    const output = createMockOutput()

    const onBuildStart = vi.fn()
    const onPreReleaseInInteractiveAutoUpdate = vi.fn()

    await buildStudio(
      buildOptions(
        {
          autoUpdatesEnabled: true,
          compareDependencyVersions: async () => ({
            mismatched: [],
            unresolvedPrerelease: [{pkg: 'sanity', version: '5.11.1-alpha.14'}],
          }),
          output,
        },
        {
          onBuildStart,
          onPreReleaseInInteractiveAutoUpdate,
        },
      ),
    )

    expect(onPreReleaseInInteractiveAutoUpdate).toHaveBeenCalled()
    expect(onBuildStart).toHaveBeenCalledWith({message: 'Build Sanity Studio'})
  })

  test('checks environment variables and the build output for secrets, with the secretScan config', async () => {
    const output = createMockOutput()
    const env = {SANITY_STUDIO_TOKEN: 'value'}
    const reportedSecrets = new Set(['value'])
    mockGetStudioEnvironmentVariables.mockImplementation(() => env)
    mockWarnAboutSecretEnvironmentVariables.mockReturnValueOnce(reportedSecrets)

    await buildStudio(
      buildOptions({
        output,
        secretScan: {allowEnvironmentVariables: ['SANITY_STUDIO_OK'], onDetect: 'fail'},
      }),
    )

    expect(mockWarnAboutSecretEnvironmentVariables).toHaveBeenCalledWith(output, env, 'studio', {
      allowedKeys: ['SANITY_STUDIO_OK'],
      onDetect: 'fail',
    })
    expect(mockWarnAboutSecretsInBuildOutput).toHaveBeenCalledWith(
      output,
      resolve('/tmp/dist'),
      'studio',
      {
        ignoredValues: reportedSecrets,
        onDetect: 'fail',
      },
    )
  })

  test('outputs include environment variables', async () => {
    const output = createMockOutput()

    mockGetStudioEnvironmentVariables.mockImplementation(() => ({
      SANITY_STUDIO_TEST_VAR: 'test-value',
    }))

    await buildStudio(buildOptions({output}))

    expect(mockGetStudioEnvironmentVariables).toHaveBeenCalled()
    expect(output.log).toHaveBeenCalledWith('  - SANITY_STUDIO_TEST_VAR')
    expect(output.log).toHaveBeenCalledWith(
      expect.stringContaining('public, even when the studio requires signing in'),
    )
  })

  test('should skip version mismatch prompt after disabling auto-updates for prerelease', async () => {
    const output = createMockOutput()

    // First select call is for prerelease prompt
    const onBuildStart = vi.fn()
    const onPreReleaseInInteractiveAutoUpdate = vi.fn()
    const onVersionMismatchInInteractiveAutoUpdate = vi.fn()

    await buildStudio(
      buildOptions(
        {
          autoUpdatesEnabled: true,
          compareDependencyVersions: async () => ({
            mismatched: [{installed: '3.0.0', pkg: '@sanity/vision', remote: '3.1.0'}],
            unresolvedPrerelease: [{pkg: 'sanity', version: '5.11.1-alpha.14'}],
          }),
          output,
        },
        {
          onBuildStart,
          onPreReleaseInInteractiveAutoUpdate,
          onVersionMismatchInInteractiveAutoUpdate,
        },
      ),
    )

    expect(onPreReleaseInInteractiveAutoUpdate).toHaveBeenCalled()
    expect(onBuildStart).toHaveBeenCalledWith({message: 'Build Sanity Studio'})
    expect(onVersionMismatchInInteractiveAutoUpdate).not.toHaveBeenCalled()
  })

  test('should skip version prompt in unattended mode and show warning', async () => {
    const output = createMockOutput()

    const onBuildStart = vi.fn()
    const onVersionMismatchInNonInteractiveAutoUpdate = vi.fn()

    await buildStudio(
      buildOptions(
        {
          autoUpdatesEnabled: true,
          compareDependencyVersions: async () => ({
            mismatched: [{installed: '3.0.0', pkg: 'sanity', remote: '3.1.0'}],
            unresolvedPrerelease: [],
          }),
          output,
          unattendedMode: true,
        },
        {
          onBuildStart,
          onVersionMismatchInNonInteractiveAutoUpdate,
        },
      ),
    )

    expect(onVersionMismatchInNonInteractiveAutoUpdate).toHaveBeenCalledWith({
      versionMismatchWarning: expect.stringContaining(
        'local version: 3.0.0, runtime version: 3.1.0',
      ),
    })
    expect(onBuildStart).toHaveBeenCalledWith({message: 'Build Sanity Studio'})
  })

  test('should skip version prompt in non-interactive mode and show warning', async () => {
    const output = createMockOutput()

    mockedIsInteractive.mockReturnValue(false)

    const onBuildStart = vi.fn()
    const onVersionMismatchInNonInteractiveAutoUpdate = vi.fn()

    await buildStudio(
      buildOptions(
        {
          autoUpdatesEnabled: true,
          compareDependencyVersions: async () => ({
            mismatched: [{installed: '3.0.0', pkg: 'sanity', remote: '3.1.0'}],
            unresolvedPrerelease: [],
          }),
          output,
        },
        {
          onBuildStart,
          onVersionMismatchInNonInteractiveAutoUpdate,
        },
      ),
    )

    expect(onVersionMismatchInNonInteractiveAutoUpdate).toHaveBeenCalledWith({
      versionMismatchWarning: expect.stringContaining(
        'local version: 3.0.0, runtime version: 3.1.0',
      ),
    })
    expect(onBuildStart).toHaveBeenCalledWith({message: 'Build Sanity Studio'})
  })

  test('passes a vision entry with cssFile when @sanity/vision is installed locally', async () => {
    const output = createMockOutput()

    mockGetLocalPackageVersion.mockResolvedValueOnce('3.5.0')

    await buildStudio(buildOptions({appId: 'my-app-id', autoUpdatesEnabled: true, output}))

    const sanityDependencies = vi.mocked(getAutoUpdatesImportMap).mock.calls[0][0]
    expect(sanityDependencies).toEqual(
      expect.arrayContaining([
        expect.objectContaining({cssFile: 'index.css', name: 'sanity'}),
        expect.objectContaining({
          cssFile: 'index.css',
          name: '@sanity/vision',
          version: '3.5.0',
        }),
      ]),
    )

    // The same dependency array is passed to getAutoUpdatesCssUrls
    expect(vi.mocked(getAutoUpdatesCssUrls).mock.calls[0][0]).toBe(sanityDependencies)
  })

  test('warns and builds when the runtime version check cannot reach Module Server', async () => {
    const output = createMockOutput()
    const onBuildStart = vi.fn()

    await buildStudio(
      buildOptions(
        {
          autoUpdatesEnabled: true,
          compareDependencyVersions: async () => ({
            mismatched: [],
            unavailable: [
              {pkg: 'sanity', reason: 'HTTP 503 Service Unavailable'},
              {pkg: '@sanity/vision', reason: 'HTTP 503 Service Unavailable'},
            ],
            unresolvedPrerelease: [],
          }),
          output,
        },
        {onBuildStart},
      ),
    )

    expect(output.warn).toHaveBeenCalledWith(
      expect.stringContaining('Could not check the runtime version of sanity, @sanity/vision'),
    )
    expect(output.warn).toHaveBeenCalledWith(
      expect.stringContaining('HTTP 503 Service Unavailable'),
    )
    expect(onBuildStart).toHaveBeenCalledWith({message: 'Build Sanity Studio'})
  })

  test('should not check appId when auto-updates are disabled', async () => {
    const output = createMockOutput()

    const mockCheckAppId = vi.fn()

    await buildStudio(buildOptions({checkAppId: mockCheckAppId, output}))

    expect(mockCheckAppId).not.toHaveBeenCalled()
  })

  test('should check appId when auto-updates are enabled', async () => {
    const output = createMockOutput()

    const mockCheckAppId = vi.fn()

    await buildStudio(buildOptions({autoUpdatesEnabled: true, checkAppId: mockCheckAppId, output}))

    expect(mockCheckAppId).toHaveBeenCalled()
  })
  describe('federation manifest', () => {
    let outDir: string
    beforeEach(async () => {
      outDir = await mkdtemp(join(tmpdir(), 'build-studio-'))
    })
    afterEach(async () => {
      await rm(outDir, {force: true, recursive: true})
    })

    test('resolves to the mf-manifest.json a federated build writes', async () => {
      const output = createMockOutput()
      mockedBuildStaticFiles.mockImplementation(async ({outputDir}) => {
        await mkdir(outputDir, {recursive: true})
        await writeFile(join(outputDir, 'mf-manifest.json'), '{"id":"my-studio"}')
        return {chunks: []}
      })

      await expect(
        buildStudio(buildOptions({isWorkbenchApp: true, outDir, output, unattendedMode: true})),
      ).resolves.toEqual({mfManifest: {id: 'my-studio'}})
    })

    test('resolves to no manifest for a build that is not federated', async () => {
      const output = createMockOutput()
      const onBuildFail = vi.fn()

      await expect(
        buildStudio(buildOptions({outDir, output, unattendedMode: true}, {onBuildFail})),
      ).resolves.toEqual({mfManifest: undefined})
      expect(onBuildFail).not.toHaveBeenCalled()
    })

    test('fails a federated build whose output lacks mf-manifest.json, naming the file', async () => {
      const output = createMockOutput()
      mockedBuildStaticFiles.mockImplementation(async ({outputDir}) => {
        await mkdir(outputDir, {recursive: true})
        return {chunks: []}
      })
      const onBuildFail = vi.fn()

      await buildStudio(
        buildOptions({isWorkbenchApp: true, outDir, output, unattendedMode: true}, {onBuildFail}),
      )

      expect(onBuildFail).toHaveBeenCalledWith({
        message: `Failed to build Sanity Studio: "${join(outDir, 'mf-manifest.json')}" does not exist; a federation build created with "sanity build" writes it.`,
      })
    })
  })
  describe('export usage', () => {
    let outDir: string
    beforeEach(async () => {
      outDir = await mkdtemp(join(tmpdir(), 'build-studio-usage-'))
      vi.stubEnv('DO_NOT_TRACK', '')
    })
    afterEach(async () => {
      await rm(outDir, {force: true, recursive: true})
    })

    const internals = 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver'

    const expectedUsage = {
      imports: [
        {entry: 'sanity', importers: ['project'], kind: 'deprecated', name: 'useOldThing'},
        {entry: internals, importers: ['project'], kind: 'internal', name: 'useInternal'},
      ],
      sanityVersion: '3.0.0',
      version: 1,
    }

    test('logs the trace and writes the file after a successful build', async () => {
      mockReadDeprecatedExports.mockResolvedValue({sanity: ['useOldThing']})
      buildImporting(
        `import {useOldThing, useClient} from 'sanity'\nimport {useInternal} from '${internals}'`,
      )

      await buildStudio(
        buildOptions({
          appId: 'config-app-id',
          calledFromDeploy: true,
          organizationId: 'org-id',
          outDir,
          output: createMockOutput(),
          telemetryAppId: 'deployed-app-id',
          unattendedMode: true,
        }),
      )

      expect(mockReadDeprecatedExports).toHaveBeenCalledWith('/tmp')
      const trace = mockTraces.get('Studio Export Usage')
      expect(trace?.log).toHaveBeenCalledTimes(1)
      expect(trace?.log).toHaveBeenCalledWith({
        ...expectedUsage,
        appId: 'deployed-app-id',
        autoUpdates: false,
        calledFromDeploy: true,
        organizationId: 'org-id',
      })
      expect(trace?.complete).toHaveBeenCalled()
      expect(trace?.error).not.toHaveBeenCalled()

      const file = await readFile(join(outDir, 'static', EXPORT_USAGE_FILE_NAME), 'utf8')
      expect(JSON.parse(file)).toEqual(expectedUsage)
    })

    test('logs the trace with no imports and falls back to the configured app id', async () => {
      buildImporting(`import {useClient} from 'sanity'`)

      await buildStudio(
        buildOptions({
          appId: 'config-app-id',
          outDir,
          output: createMockOutput(),
          unattendedMode: true,
        }),
      )

      expect(mockTraces.get('Studio Export Usage')?.log).toHaveBeenCalledWith({
        appId: 'config-app-id',
        autoUpdates: false,
        calledFromDeploy: false,
        imports: [],
        organizationId: undefined,
        sanityVersion: '3.0.0',
        version: 1,
      })
    })

    test('does not write the file when DO_NOT_TRACK is set', async () => {
      vi.stubEnv('DO_NOT_TRACK', '1')
      buildImporting(`import {useInternal} from '${internals}'`)

      await buildStudio(buildOptions({outDir, output: createMockOutput(), unattendedMode: true}))

      await expect(
        readFile(join(outDir, 'static', EXPORT_USAGE_FILE_NAME), 'utf8'),
      ).rejects.toThrow('ENOENT')
    })

    test('does not fail the build when the file cannot be written', async () => {
      const onBuildFail = vi.fn()
      await writeFile(join(outDir, 'static'), 'not a directory')
      buildImporting(`import {useInternal} from '${internals}'`)

      await buildStudio(
        buildOptions({outDir, output: createMockOutput(), unattendedMode: true}, {onBuildFail}),
      )

      expect(onBuildFail).not.toHaveBeenCalled()
      expect(mockTraces.get('Studio Export Usage')?.complete).toHaveBeenCalled()
    })

    test('errors the trace and writes no file when the build fails', async () => {
      const error = new Error('bundle failed')
      mockedBuildStaticFiles.mockRejectedValue(error)

      await buildStudio(buildOptions({outDir, output: createMockOutput(), unattendedMode: true}))

      const trace = mockTraces.get('Studio Export Usage')
      expect(trace?.log).not.toHaveBeenCalled()
      expect(trace?.error).toHaveBeenCalledWith(error)
      await expect(
        readFile(join(outDir, 'static', EXPORT_USAGE_FILE_NAME), 'utf8'),
      ).rejects.toThrow('ENOENT')
    })
  })
})
