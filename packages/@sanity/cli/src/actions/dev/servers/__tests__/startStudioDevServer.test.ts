import {type CliConfig, exitCodes} from '@sanity/cli-core'
import {spinner} from '@sanity/cli-core/ux'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {
  createDevOptions,
  createMockDevServer,
  createMockOutput,
  DEV_FLAGS,
  DEV_SERVER_CONFIG,
  studioWorkbenchApp,
} from '../../__tests__/testHelpers.js'
import {startStudioDevServer} from '../startStudioDevServer.js'

const mockStartDevServer = vi.hoisted(() => vi.fn())
const mockGracefulServerDeath = vi.hoisted(() => vi.fn())
const mockGetDevServerConfig = vi.hoisted(() => vi.fn())
const mockGetProjectCliClient = vi.hoisted(() => vi.fn())
const mockGetDashboardAppURL = vi.hoisted(() => vi.fn())
const mockCheckStudioDependencyVersions = vi.hoisted(() => vi.fn())
const mockCheckRequiredDependencies = vi.hoisted(() => vi.fn())
const mockShouldAutoUpdate = vi.hoisted(() => vi.fn())
const mockCompareDependencyVersions = vi.hoisted(() => vi.fn())
const mockGetLocalPackageVersion = vi.hoisted(() => vi.fn())
const mockGetAppId = vi.hoisted(() => vi.fn())
const mockGetPackageManagerChoice = vi.hoisted(() => vi.fn())
const mockUpgradePackages = vi.hoisted(() => vi.fn())
const mockIsInteractive = vi.hoisted(() => vi.fn())
const mockConfirm = vi.hoisted(() => vi.fn())
const mockHasLocalUnclaimedProject = vi.hoisted(() => vi.fn())

vi.mock('../../../../server/devServer.js', () => ({
  startDevServer: mockStartDevServer,
}))
vi.mock('../../../../server/gracefulServerDeath.js', () => ({
  gracefulServerDeath: mockGracefulServerDeath,
}))
vi.mock('../getDevServerConfig.js', () => ({
  getDevServerConfig: mockGetDevServerConfig,
}))
vi.mock('../getDashboardAppUrl.js', () => ({
  getDashboardAppURL: mockGetDashboardAppURL,
}))
vi.mock('@sanity/cli-build/_internal/build', () => ({
  checkRequiredDependencies: mockCheckRequiredDependencies,
  checkStudioDependencyVersions: mockCheckStudioDependencyVersions,
  compareDependencyVersions: mockCompareDependencyVersions,
  getUnavailableVersionsWarning: (unavailable: Array<{pkg: string}>) =>
    `Could not check the runtime version of ${unavailable.map((entry) => entry.pkg).join(', ')}`,
}))
vi.mock('../../../build/shouldAutoUpdate.js', () => ({
  shouldAutoUpdate: mockShouldAutoUpdate,
}))
vi.mock('../../../../util/appId.js', () => ({
  getAppId: mockGetAppId,
}))
vi.mock('../../../../util/packageManager/packageManagerChoice.js', () => ({
  getPackageManagerChoice: mockGetPackageManagerChoice,
}))
vi.mock('../../../../util/packageManager/upgradePackages.js', () => ({
  upgradePackages: mockUpgradePackages,
}))
vi.mock('../../../../util/unclaimedProjects.js', () => ({
  hasLocalUnclaimedProject: mockHasLocalUnclaimedProject,
}))
vi.mock('@sanity/cli-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sanity/cli-core')>()
  return {
    ...actual,
    getLocalPackageVersion: mockGetLocalPackageVersion,
    getProjectCliClient: mockGetProjectCliClient,
    isInteractive: mockIsInteractive,
  }
})
vi.mock('@sanity/cli-core/ux', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sanity/cli-core/ux')>()
  return {
    ...actual,
    confirm: mockConfirm,
    logSymbols: {error: '✗', info: 'ℹ', success: '✓', warning: '⚠'},
    spinner: vi.fn(() => ({
      fail: vi.fn(),
      start: vi.fn(() => ({fail: vi.fn(), succeed: vi.fn()})),
      succeed: vi.fn(),
    })),
  }
})

describe('startStudioDevServer', () => {
  beforeEach(() => {
    mockCheckStudioDependencyVersions.mockResolvedValue(undefined)
    mockCheckRequiredDependencies.mockResolvedValue({installedSanityVersion: '3.50.0'})
    mockShouldAutoUpdate.mockReturnValue(false)
    mockGetDevServerConfig.mockReturnValue(DEV_SERVER_CONFIG)
    mockStartDevServer.mockResolvedValue(createMockDevServer())
    mockGetLocalPackageVersion.mockResolvedValue('5.0.0')
    mockGracefulServerDeath.mockImplementation((_cmd, _host, _port, err) => err)
    mockGetAppId.mockReturnValue('app-id')
    mockIsInteractive.mockReturnValue(false)
    mockGetDashboardAppURL.mockResolvedValue('https://sanity.io/@org-x?dev=http://localhost:3333')
    mockHasLocalUnclaimedProject.mockReturnValue(false)
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  test('starts the dev server and returns close/server', async () => {
    const result = await startStudioDevServer(createDevOptions())

    expect(mockCheckStudioDependencyVersions).toHaveBeenCalledWith(
      '/tmp/sanity-project',
      expect.anything(),
    )
    expect(mockCheckRequiredDependencies).toHaveBeenCalled()
    expect(mockStartDevServer).toHaveBeenCalled()
    expect(spinner).toHaveBeenCalledWith({isSilent: false, text: 'Starting dev server'})
    expect(result.started).toBe(true)
    if (!result.started) throw new Error('expected the server to start')
    expect(result.close).toBeDefined()
    expect(result.server).toBeDefined()
  })

  test('reports the URL from startDevServer in the summary and ready line', async () => {
    const started = createMockDevServer({url: 'https://[::1]:4443/studio/'})
    mockStartDevServer.mockResolvedValueOnce(started)
    const options = createDevOptions()

    const result = await startStudioDevServer(options)

    expect(result).toStrictEqual({
      close: started.close,
      server: started.server,
      started: true,
      summary: {
        durationMs: expect.any(Number),
        notices: [],
        organizationId: null,
        serverUrl: 'https://[::1]:4443',
        title: null,
        type: 'studio',
        url: 'https://[::1]:4443/studio/',
        viteVersion: '5.0.0',
      },
    })
    expect(options.output.log).toHaveBeenCalledWith(
      expect.stringContaining('https://[::1]:4443/studio/'),
    )
  })

  test('prints no ready line when quiet', async () => {
    const options = createDevOptions({quiet: true})

    const result = await startStudioDevServer(options)

    expect(result.started).toBe(true)
    expect(spinner).toHaveBeenCalledWith(expect.objectContaining({isSilent: true}))
    expect(options.output.log).not.toHaveBeenCalled()
  })

  describe('unclaimed sign-in URL', () => {
    const unclaimedOptions = createDevOptions({
      cliConfig: {api: {projectId: 'abc123'}} as CliConfig,
    })

    afterEach(() => {
      vi.unstubAllEnvs()
    })

    test('prints plain ready URL and a non-secret #token=$token template for a locally unclaimed project', async () => {
      vi.stubEnv('SANITY_AUTH_TOKEN', 'sk-robot-token')
      mockHasLocalUnclaimedProject.mockReturnValue(true)

      const result = await startStudioDevServer(unclaimedOptions)

      expect(mockHasLocalUnclaimedProject).toHaveBeenCalledWith('abc123')
      expect(unclaimedOptions.output.log).toHaveBeenNthCalledWith(
        1,
        expect.stringContaining('http://localhost:3333/'),
      )
      expect(unclaimedOptions.output.log).toHaveBeenNthCalledWith(
        1,
        expect.not.stringContaining('#token='),
      )
      expect(unclaimedOptions.output.log).toHaveBeenCalledWith(
        expect.stringContaining('http://localhost:3333/#token=$token'),
      )
      expect(unclaimedOptions.output.log).toHaveBeenCalledWith(
        expect.stringContaining('SANITY_AUTH_TOKEN in .env.local'),
      )
      expect(unclaimedOptions.output.log).toHaveBeenCalledWith(
        expect.stringContaining('sanity projects unclaimed --project abc123'),
      )
      expect(unclaimedOptions.output.log).toHaveBeenCalledWith(
        expect.stringContaining('URL-encode'),
      )
      for (const args of vi.mocked(unclaimedOptions.output.log).mock.calls) {
        expect(args.join(' ')).not.toContain('sk-robot-token')
      }
      expect(result).toMatchObject({summary: {url: 'http://localhost:3333/'}})
    })

    test('omits the sign-in template hint and token with --json', async () => {
      vi.stubEnv('SANITY_AUTH_TOKEN', 'sk-robot-token')
      mockHasLocalUnclaimedProject.mockReturnValue(true)
      const output = createMockOutput()

      const result = await startStudioDevServer({
        ...unclaimedOptions,
        flags: {...DEV_FLAGS, json: true},
        output,
      })

      expect(output.log).toHaveBeenCalledWith(
        expect.stringContaining('running at http://localhost:3333/'),
      )
      expect(output.log).not.toHaveBeenCalledWith(expect.stringContaining('#token='))
      expect(output.log).not.toHaveBeenCalledWith(expect.stringContaining('sk-robot-token'))
      expect(mockHasLocalUnclaimedProject).not.toHaveBeenCalled()
      expect(result).toMatchObject({summary: {url: 'http://localhost:3333/'}})
    })

    test('prints the ready URL without a sign-in hint for a claimed project', async () => {
      vi.stubEnv('SANITY_AUTH_TOKEN', 'sk-user-token')
      mockHasLocalUnclaimedProject.mockReturnValue(false)

      await startStudioDevServer(unclaimedOptions)

      expect(unclaimedOptions.output.log).toHaveBeenCalledWith(
        expect.stringContaining('running at http://localhost:3333/'),
      )
      expect(unclaimedOptions.output.log).not.toHaveBeenCalledWith(
        expect.stringContaining('#token='),
      )
      expect(unclaimedOptions.output.log).not.toHaveBeenCalledWith(
        expect.stringContaining('sk-user-token'),
      )
    })

    test('does not consult the unclaimed registry or print a hint when SANITY_AUTH_TOKEN is unset', async () => {
      vi.stubEnv('SANITY_AUTH_TOKEN', '')

      await startStudioDevServer(unclaimedOptions)

      expect(mockHasLocalUnclaimedProject).not.toHaveBeenCalled()
      expect(unclaimedOptions.output.log).not.toHaveBeenCalledWith(
        expect.stringContaining('#token='),
      )
    })

    test('logs nothing when quiet even for a locally unclaimed project', async () => {
      vi.stubEnv('SANITY_AUTH_TOKEN', 'sk-robot-token')
      mockHasLocalUnclaimedProject.mockReturnValue(true)
      const output = createMockOutput()

      await startStudioDevServer({
        ...unclaimedOptions,
        output,
        quiet: true,
      })

      expect(output.log).not.toHaveBeenCalled()
      expect(mockHasLocalUnclaimedProject).not.toHaveBeenCalled()
    })
  })

  test('logs schema-extraction info line when enabled in cliConfig', async () => {
    const output = createMockOutput()
    await startStudioDevServer(
      createDevOptions({
        cliConfig: {schemaExtraction: {enabled: true}} as CliConfig,
        output,
      }),
    )

    expect(output.log).toHaveBeenCalledWith(expect.stringContaining('schema extraction'))
  })

  test('wraps startup failures via gracefulServerDeath', async () => {
    const originalErr = Object.assign(new Error('boom'), {code: 'EADDRINUSE'})
    const wrappedErr = new Error('port in use')
    mockStartDevServer.mockRejectedValueOnce(originalErr)
    mockGracefulServerDeath.mockReturnValueOnce(wrappedErr)

    let error: unknown
    try {
      await startStudioDevServer(createDevOptions())
    } catch (err) {
      error = err
    }

    expect(error).toBeInstanceOf(Error)
    expect(error).toBe(wrappedErr)
    expect(mockGracefulServerDeath).toHaveBeenCalledWith('dev', 'localhost', 3333, originalErr)
  })

  describe('load-in-dashboard', () => {
    test('passes the resolved server URL to the dashboard', async () => {
      mockStartDevServer.mockResolvedValue(createMockDevServer({url: 'http://[::1]:3333/'}))
      mockGetProjectCliClient.mockResolvedValue({
        projects: {
          getById: vi.fn().mockResolvedValue({organizationId: 'org-x'}),
        },
      })
      const output = createMockOutput()

      const result = await startStudioDevServer(
        createDevOptions({
          cliConfig: {api: {projectId: 'proj-1'}} as CliConfig,
          flags: {...DEV_FLAGS, 'load-in-dashboard': true},
          output,
        }),
      )

      expect(mockGetDashboardAppURL).toHaveBeenCalledWith({
        organizationId: 'org-x',
        serverUrl: 'http://[::1]:3333',
      })
      expect(output.log).toHaveBeenCalledWith('Dev server started on port 3333')
      expect(output.log).toHaveBeenCalledWith('View your studio in the Sanity dashboard here:')
      expect(output.log).toHaveBeenCalledWith(
        expect.stringContaining('https://sanity.io/@org-x?dev=http://localhost:3333'),
      )
      expect(result).toMatchObject({
        summary: {
          organizationId: 'org-x',
          serverUrl: 'http://[::1]:3333',
          url: 'https://sanity.io/@org-x?dev=http://localhost:3333',
        },
      })
    })

    test('errors when projectId is missing', async () => {
      const output = createMockOutput()

      await startStudioDevServer(
        createDevOptions({flags: {...DEV_FLAGS, 'load-in-dashboard': true}, output}),
      )

      expect(output.error).toHaveBeenCalledWith('Project Id is required to load in dashboard', {
        exit: exitCodes.RUNTIME_ERROR,
      })
    })

    test('ignores the flag for workbench studios', async () => {
      const output = createMockOutput()

      await startStudioDevServer(
        createDevOptions({
          cliConfig: {api: {projectId: 'proj-1'}, app: studioWorkbenchApp()} as CliConfig,
          flags: {...DEV_FLAGS, 'load-in-dashboard': true},
          output,
        }),
      )

      expect(mockGetProjectCliClient).not.toHaveBeenCalled()
      expect(mockGetDashboardAppURL).not.toHaveBeenCalled()
      const logCalls = (output.log as ReturnType<typeof vi.fn>).mock.calls.flat()
      expect(logCalls.some((c) => String(c).includes('dashboard'))).toBe(false)
    })
  })

  describe('auto-updates', () => {
    beforeEach(() => {
      mockShouldAutoUpdate.mockReturnValue(true)
    })

    test('throws when installed sanity version cannot be parsed', async () => {
      mockCheckRequiredDependencies.mockResolvedValueOnce({installedSanityVersion: 'not-a-version'})

      let error: unknown
      try {
        await startStudioDevServer(createDevOptions())
      } catch (err) {
        error = err
      }

      expect(error).toBeInstanceOf(Error)
      expect((error as Error).message).toContain('Failed to parse installed Sanity version')
    })

    test('logs info line when auto-updates enabled and versions match', async () => {
      mockCompareDependencyVersions.mockResolvedValueOnce({
        mismatched: [],
        unresolvedPrerelease: [],
      })
      const output = createMockOutput()

      await startStudioDevServer(createDevOptions({output}))

      expect(output.log).toHaveBeenCalledWith(expect.stringContaining('auto-updates'))
      expect(mockCompareDependencyVersions).toHaveBeenCalled()
    })

    test('warns for each unresolved prerelease dependency', async () => {
      mockCompareDependencyVersions.mockResolvedValueOnce({
        mismatched: [],
        unresolvedPrerelease: [{pkg: 'sanity', version: '3.50.0-rc.1'}],
      })
      const output = createMockOutput()

      await startStudioDevServer(createDevOptions({output}))

      expect(output.warn).toHaveBeenCalledWith(expect.stringContaining('prerelease'))
    })

    test('warns when Module Server does not answer the runtime version check', async () => {
      mockCompareDependencyVersions.mockResolvedValueOnce({
        mismatched: [],
        unavailable: [{pkg: 'sanity', reason: 'HTTP 502 Bad Gateway'}],
        unresolvedPrerelease: [],
      })
      const output = createMockOutput()

      await startStudioDevServer(createDevOptions({output}))

      expect(output.warn).toHaveBeenCalledWith('Could not check the runtime version of sanity')
    })

    test('warns when compareDependencyVersions throws', async () => {
      mockCompareDependencyVersions.mockRejectedValueOnce(new Error('network down'))
      const output = createMockOutput()

      await startStudioDevServer(createDevOptions({output}))

      expect(output.warn).toHaveBeenCalledWith(
        expect.stringContaining('Failed to compare local versions'),
      )
    })

    test('logs mismatch message non-interactively without prompting', async () => {
      mockCompareDependencyVersions.mockResolvedValueOnce({
        mismatched: [{installed: '3.49.0', pkg: 'sanity', remote: '3.50.0'}],
        unresolvedPrerelease: [],
      })
      mockIsInteractive.mockReturnValue(false)
      const output = createMockOutput()

      await startStudioDevServer(createDevOptions({output}))

      expect(output.log).toHaveBeenCalledWith(
        expect.stringContaining('different from the versions'),
      )
      expect(mockConfirm).not.toHaveBeenCalled()
      expect(mockUpgradePackages).not.toHaveBeenCalled()
    })

    test('logs mismatch message without prompting with --json', async () => {
      mockCompareDependencyVersions.mockResolvedValueOnce({
        mismatched: [{installed: '3.49.0', pkg: 'sanity', remote: '3.50.0'}],
        unresolvedPrerelease: [],
      })
      mockIsInteractive.mockReturnValue(true)
      const output = createMockOutput()

      await startStudioDevServer(createDevOptions({flags: {...DEV_FLAGS, json: true}, output}))

      expect(output.log).toHaveBeenCalledWith(
        expect.stringContaining('different from the versions'),
      )
      expect(mockConfirm).not.toHaveBeenCalled()
    })

    test('prompts and upgrades packages interactively when user confirms', async () => {
      mockCompareDependencyVersions.mockResolvedValueOnce({
        mismatched: [{installed: '3.49.0', pkg: 'sanity', remote: '3.50.0'}],
        unresolvedPrerelease: [],
      })
      mockIsInteractive.mockReturnValue(true)
      mockConfirm.mockResolvedValueOnce(true)
      mockGetPackageManagerChoice.mockResolvedValueOnce({chosen: 'pnpm'})

      await startStudioDevServer(createDevOptions())

      expect(mockConfirm).toHaveBeenCalled()
      expect(mockUpgradePackages).toHaveBeenCalledWith(
        expect.objectContaining({
          packageManager: 'pnpm',
          packages: [['sanity', '3.50.0']],
        }),
        expect.anything(),
      )
    })

    test('skips the startup checks and notices when the workbench restarts the server', async () => {
      mockShouldAutoUpdate.mockReturnValue(true)
      mockIsInteractive.mockReturnValue(true)
      const options = createDevOptions({
        cliConfig: {schemaExtraction: {enabled: true}} as CliConfig,
        isRestarting: true,
        quiet: true,
      })

      const result = await startStudioDevServer(options)

      expect(result.started).toBe(true)
      expect(mockShouldAutoUpdate).not.toHaveBeenCalled()
      expect(mockCompareDependencyVersions).not.toHaveBeenCalled()
      expect(mockCheckStudioDependencyVersions).not.toHaveBeenCalled()
      expect(options.output.log).not.toHaveBeenCalledWith(
        expect.stringContaining('schema extraction'),
      )
    })

    test('does not upgrade when user declines the prompt', async () => {
      mockCompareDependencyVersions.mockResolvedValueOnce({
        mismatched: [{installed: '3.49.0', pkg: 'sanity', remote: '3.50.0'}],
        unresolvedPrerelease: [],
      })
      mockIsInteractive.mockReturnValue(true)
      mockConfirm.mockResolvedValueOnce(false)

      await startStudioDevServer(createDevOptions())

      expect(mockConfirm).toHaveBeenCalled()
      expect(mockUpgradePackages).not.toHaveBeenCalled()
    })
  })
})
