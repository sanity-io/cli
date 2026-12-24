import {PassThrough} from 'node:stream'
import {styleText} from 'node:util'

import {afterEach, beforeEach, describe, expect, onTestFinished, test, vi} from 'vitest'

import {startWorkbenchDev, type StartWorkbenchDevOptions} from '../startWorkbenchDev.js'
import {
  createMockOutput,
  createMockViteServer,
  mediaLibraryCliConfig,
  mockWorkbenchServer,
  workbenchCliConfig,
} from './devTestHelpers.js'

const mockStartWorkbenchDevServer = vi.hoisted(() => vi.fn())
const mockStartDevServerRegistration = vi.hoisted(() => vi.fn())
const mockGetCliConfigUncached = vi.hoisted(() => vi.fn())
const mockFetchDevSummaryDetails = vi.hoisted(() => vi.fn())

vi.mock('@sanity/cli-core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sanity/cli-core')>()),
  getCliConfigUncached: mockGetCliConfigUncached,
}))
vi.mock('../startWorkbenchDevServer.js', () => ({
  startWorkbenchDevServer: mockStartWorkbenchDevServer,
  startWorkbenchRemoteCoordinator: () => ({close: vi.fn()}),
}))
vi.mock('../devSummary.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../devSummary.js')>()),
  fetchDevSummaryDetails: mockFetchDevSummaryDetails,
}))
vi.mock('../startDevServerRegistration.js', () => ({
  startDevServerRegistration: mockStartDevServerRegistration,
}))

/** A started app/studio dev server result, with a distinct close per call. */
function mockAppServer({port = 3334}: {port?: number} = {}) {
  return {
    close: vi.fn().mockResolvedValue(undefined),
    server: createMockViteServer({port}),
    started: true as const,
    summary: {
      durationMs: 0,
      notices: [],
      organizationId: null,
      serverUrl: `http://localhost:${port}`,
      title: null,
      type: 'coreApp' as const,
      url: `http://localhost:${port}`,
    },
  }
}

const mockStartAppServer = vi.hoisted(() => vi.fn())
const mockExtractManifest = vi.hoisted(() => vi.fn())
const mockCheckForDeprecatedAppId = vi.hoisted(() => vi.fn())

function run(overrides: Partial<StartWorkbenchDevOptions> = {}) {
  return startWorkbenchDev({
    cacheDir: '/tmp/sanity-project/.sanity/vite',
    checkForDeprecatedAppId: mockCheckForDeprecatedAppId,
    cliConfig: workbenchCliConfig(),
    extractManifest: mockExtractManifest,
    httpHost: 'localhost',
    httpPort: 3333,
    isApp: true,
    output: createMockOutput(),
    reactStrictMode: false,
    startAppServer: mockStartAppServer,
    workDir: '/tmp/sanity-project',
    ...overrides,
  })
}

/** Pull the rebuild hook the orchestrator handed to the registration. */
function passedRebuild(): () => Promise<unknown> {
  return mockStartDevServerRegistration.mock.calls[0][0].onInterfaceSetChange
}

/** The signal handler installed last. */
function installedSignalHandler(): (signal: NodeJS.Signals) => void {
  return process.listeners('SIGINT').at(-1) as (signal: NodeJS.Signals) => void
}

describe('startWorkbenchDev', () => {
  beforeEach(() => {
    mockStartWorkbenchDevServer.mockResolvedValue(mockWorkbenchServer())
    mockStartDevServerRegistration.mockResolvedValue({close: vi.fn().mockResolvedValue(undefined)})
    mockStartAppServer.mockResolvedValue(mockAppServer({port: 3334}))
    mockGetCliConfigUncached.mockResolvedValue(workbenchCliConfig())
    mockFetchDevSummaryDetails.mockResolvedValue({
      deployment: {createdAt: '2026-05-12T10:00:00.000Z', deployedBy: 'Jules'},
      organizationName: 'Acme',
    })
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  describe('port + URL announcement', () => {
    test('binds the app server to the next port and silences its URL when the workbench runs', async () => {
      await run()

      expect(mockStartAppServer).toHaveBeenCalledWith(
        expect.objectContaining({httpPort: 3334, quiet: true}),
      )
    })

    test('runs the workbench shell in development mode', async () => {
      await run()

      expect(mockStartWorkbenchDevServer).toHaveBeenCalledWith(
        expect.objectContaining({reactStrictMode: false}),
      )
    })

    test('keeps the configured port and announces the URL when the workbench is unavailable', async () => {
      mockStartWorkbenchDevServer.mockResolvedValue(
        mockWorkbenchServer({workbenchAvailable: false}),
      )

      await run()

      expect(mockStartAppServer).toHaveBeenCalledWith(
        expect.objectContaining({httpPort: 3333, quiet: false}),
      )
    })

    test('links straight to the registered app in the Dashboard', async () => {
      mockStartDevServerRegistration.mockResolvedValue({
        close: vi.fn().mockResolvedValue(undefined),
        path: '/applications/my-app',
      })
      const output = createMockOutput()

      await run({output})

      expect(output.log).toHaveBeenCalledWith(
        expect.stringContaining(
          styleText(['blue', 'underline'], 'http://localhost:3333/applications/my-app'),
        ),
      )
    })

    test('links to the Dashboard root when the app has no path to open', async () => {
      const output = createMockOutput()

      await run({output})

      expect(output.log).toHaveBeenCalledWith(
        expect.stringContaining(`${styleText(['blue', 'underline'], 'http://localhost:3333')}\n`),
      )
    })

    test('returns the Dashboard URL, organization and deployment as the summary', async () => {
      mockStartDevServerRegistration.mockResolvedValue({
        close: vi.fn().mockResolvedValue(undefined),
        path: '/applications/my-app',
      })

      const {summary} = await run()

      expect(summary).toEqual({
        deployment: {createdAt: '2026-05-12T10:00:00.000Z', deployedBy: 'Jules'},
        durationMs: expect.any(Number),
        notices: [],
        organizationId: 'org-123',
        organizationName: 'Acme',
        serverUrl: 'http://localhost:3334',
        title: 'Test App',
        type: 'coreApp',
        url: 'http://localhost:3333/applications/my-app',
      })
    })

    test('returns the app server summary when the workbench is unavailable', async () => {
      mockStartWorkbenchDevServer.mockResolvedValue(
        mockWorkbenchServer({workbenchAvailable: false}),
      )
      const app = mockAppServer({port: 3333})
      mockStartAppServer.mockResolvedValue(app)

      const {summary} = await run()

      expect(summary).toBe(app.summary)
    })

    test('returns the app server summary when running as a workbench remote', async () => {
      vi.stubEnv('SANITY_INTERNAL_IS_WORKBENCH_REMOTE', 'true')
      onTestFinished(() => vi.unstubAllEnvs())
      const app = mockAppServer()
      mockStartAppServer.mockResolvedValue(app)

      const {summary} = await run()

      expect(summary).toBe(app.summary)
    })

    test('starts fetching details before the servers and prints them in the summary', async () => {
      const output = createMockOutput()

      await run({output})

      expect(mockFetchDevSummaryDetails.mock.invocationCallOrder[0]).toBeLessThan(
        mockStartWorkbenchDevServer.mock.invocationCallOrder[0],
      )
      expect(output.log).toHaveBeenCalledWith(expect.stringContaining('Organization  Acme'))
      expect(output.log).toHaveBeenCalledWith(expect.stringContaining('App           Test App'))
      expect(output.log).toHaveBeenCalledWith(
        expect.stringContaining(
          `Version       local preview ${styleText('dim', '· deployed May 12, 2026 by Jules')}`,
        ),
      )
    })

    test('shows the deploy date alone when the deployer is unknown', async () => {
      mockFetchDevSummaryDetails.mockResolvedValue({
        deployment: {createdAt: '2026-05-12T10:00:00.000Z', deployedBy: null},
      })
      const output = createMockOutput()

      await run({output})

      expect(output.log).toHaveBeenCalledWith(
        expect.stringContaining(
          `Version       local preview ${styleText('dim', '· deployed May 12, 2026')}\n`,
        ),
      )
    })

    test('shows "not deployed" for an app without an active deployment', async () => {
      mockFetchDevSummaryDetails.mockResolvedValue({deployment: null})
      const output = createMockOutput()

      await run({output})

      expect(output.log).toHaveBeenCalledWith(
        expect.stringContaining(
          `Version       local preview ${styleText('dim', '· not deployed')}`,
        ),
      )
    })

    test.each([
      ['by its slug', workbenchCliConfig(), 'test-app'],
      [
        'by deployment.appId over its slug',
        workbenchCliConfig({deployment: {appId: 'app-id'}}),
        'app-id',
      ],
      ['for a media library config, without an app id or slug', mediaLibraryCliConfig(), undefined],
    ])('looks the deployment up %s', async (_, cliConfig, idOrSlug) => {
      await run({cliConfig})

      expect(mockFetchDevSummaryDetails).toHaveBeenCalledWith({idOrSlug, organizationId: 'org-123'})
    })

    test('lists the organization id when its name is unavailable', async () => {
      mockFetchDevSummaryDetails.mockResolvedValue({})
      const output = createMockOutput()

      await run({output})

      expect(output.log).toHaveBeenCalledWith(expect.stringContaining('Organization  org-123'))
      expect(output.log).not.toHaveBeenCalledWith(expect.stringContaining('Version'))
    })

    test('shows the existing lock host in the URL, not the caller host', async () => {
      mockStartWorkbenchDevServer.mockResolvedValue(mockWorkbenchServer({httpHost: 'mydev.local'}))
      const output = createMockOutput()

      await run({output})

      expect(output.log).toHaveBeenCalledWith(expect.stringContaining('mydev.local:3333'))
    })

    test('falls back to localhost for a non-routable bind address', async () => {
      mockStartWorkbenchDevServer.mockResolvedValue(mockWorkbenchServer({httpHost: '0.0.0.0'}))
      const output = createMockOutput()

      await run({output})

      expect(output.log).toHaveBeenCalledWith(expect.stringContaining('http://localhost:3333'))
    })
  })

  describe('registration', () => {
    test('checks for the deprecated app id, then registers with the live server', async () => {
      const server = mockAppServer({port: 3334})
      mockStartAppServer.mockResolvedValue(server)

      await run({isApp: true})

      expect(mockCheckForDeprecatedAppId).toHaveBeenCalled()
      expect(mockStartDevServerRegistration).toHaveBeenCalledWith(
        expect.objectContaining({
          extractManifest: mockExtractManifest,
          isApp: true,
          server: server.server,
        }),
      )
    })

    test('tears down both servers and re-throws when registration fails', async () => {
      const workbench = mockWorkbenchServer()
      const appClose = vi.fn().mockResolvedValue(undefined)
      mockStartWorkbenchDevServer.mockResolvedValue(workbench)
      mockStartAppServer.mockResolvedValue({...mockAppServer({port: 3334}), close: appClose})
      const registrationError = new Error('deriveInterfaces failed')
      mockStartDevServerRegistration.mockRejectedValue(registrationError)

      const thrown = await run().catch((err) => err)

      expect(thrown).toBe(registrationError)
      expect(workbench.close).toHaveBeenCalled()
      expect(appClose).toHaveBeenCalled()
    })

    test('closes the registration on close', async () => {
      const handle = {close: vi.fn().mockResolvedValue(undefined)}
      mockStartDevServerRegistration.mockResolvedValue(handle)

      const {close} = await run()
      await close()

      expect(handle.close).toHaveBeenCalled()
    })

    test('returns a workbench-only close and skips registration when the app server does not start', async () => {
      const workbench = mockWorkbenchServer({workbenchAvailable: false})
      mockStartWorkbenchDevServer.mockResolvedValue(workbench)
      mockStartAppServer.mockResolvedValue({reason: 'missing-organization-id', started: false})

      const {close} = await run()
      await close()

      expect(workbench.close).toHaveBeenCalled()
      expect(mockStartDevServerRegistration).not.toHaveBeenCalled()
    })
  })

  describe('rebuild', () => {
    test('rebuilds the app server with a freshly-loaded config when the interface set changes', async () => {
      const first = mockAppServer({port: 3334})
      const second = mockAppServer({port: 3334})
      mockStartAppServer.mockResolvedValueOnce(first).mockResolvedValueOnce(second)
      const freshConfig = workbenchCliConfig()
      mockGetCliConfigUncached.mockResolvedValue(freshConfig)

      await run()
      await passedRebuild()()

      expect(first.close).toHaveBeenCalledTimes(1)
      expect(mockStartAppServer).toHaveBeenCalledTimes(2)
      expect(mockStartAppServer).toHaveBeenLastCalledWith(
        expect.objectContaining({cliConfig: freshConfig, isRestarting: true}),
      )
    })

    test('the rebuild hook resolves with the recreated server', async () => {
      const second = mockAppServer({port: 3335})
      mockStartAppServer
        .mockResolvedValueOnce(mockAppServer({port: 3334}))
        .mockResolvedValueOnce(second)

      await run()

      await expect(passedRebuild()()).resolves.toBe(second.server)
    })

    test('the rebuild hook rejects on an expected early exit, and close stays safe', async () => {
      const first = mockAppServer({port: 3334})
      mockStartAppServer
        .mockResolvedValueOnce(first)
        .mockResolvedValueOnce({reason: 'missing-organization-id', started: false})

      const {close} = await run()

      await expect(passedRebuild()()).rejects.toThrow(
        'Dev server did not restart after the view/web worker change',
      )
      await expect(close()).resolves.toBeUndefined()
      expect(first.close).toHaveBeenCalledTimes(1)
    })

    test('close() waits for an in-flight rebuild and closes the replacement server', async () => {
      const first = mockAppServer({port: 3334})
      const second = mockAppServer({port: 3334})
      let releaseStart!: () => void
      const startGate = new Promise<void>((resolve) => {
        releaseStart = resolve
      })
      mockStartAppServer.mockResolvedValueOnce(first).mockImplementationOnce(async () => {
        await startGate
        return second
      })

      const {close} = await run()
      const rebuild = passedRebuild()()
      const closing = close()
      releaseStart()

      await rebuild
      await closing
      expect(second.close).toHaveBeenCalledTimes(1)
    })

    test('refuses a rebuild once shutdown has started', async () => {
      const {close} = await run()
      await close()

      await expect(passedRebuild()()).rejects.toThrow('Dev server is shutting down')
      // Only the initial startup reached the app server.
      expect(mockStartAppServer).toHaveBeenCalledTimes(1)
    })
  })

  describe('signals', () => {
    test('close() is single-flight — a second call shares the same teardown', async () => {
      const appClose = vi.fn().mockResolvedValue(undefined)
      mockStartAppServer.mockResolvedValue({...mockAppServer({port: 3334}), close: appClose})

      const {close} = await run()
      await Promise.all([close(), close()])

      expect(appClose).toHaveBeenCalledTimes(1)
    })

    test('registers signal handlers and removes them on close', async () => {
      const sigintBefore = process.listenerCount('SIGINT')
      const sigtermBefore = process.listenerCount('SIGTERM')

      const {close} = await run()

      expect(process.listenerCount('SIGINT')).toBe(sigintBefore + 1)
      expect(process.listenerCount('SIGTERM')).toBe(sigtermBefore + 1)

      await close()

      expect(process.listenerCount('SIGINT')).toBe(sigintBefore)
      expect(process.listenerCount('SIGTERM')).toBe(sigtermBefore)
    })

    test('q tears down, restores the terminal, and exits cleanly', async () => {
      const exitSpy = vi.spyOn(process, 'exit').mockReturnValue(undefined as never)
      const realStdin = process.stdin
      const stdin = Object.assign(new PassThrough(), {isTTY: true, setRawMode: vi.fn()})
      Object.defineProperty(process, 'stdin', {configurable: true, value: stdin})
      try {
        const appClose = vi.fn().mockResolvedValue(undefined)
        mockStartAppServer.mockResolvedValue({...mockAppServer({port: 3334}), close: appClose})

        await run()
        stdin.write('q')
        await vi.waitFor(() => expect(exitSpy).toHaveBeenCalledWith(0))

        expect(appClose).toHaveBeenCalled()
        expect(stdin.setRawMode).toHaveBeenLastCalledWith(false)
      } finally {
        Object.defineProperty(process, 'stdin', {configurable: true, value: realStdin})
        exitSpy.mockRestore()
      }
    })

    test('re-raises the signal once teardown settles so the default exit runs', async () => {
      const killSpy = vi.spyOn(process, 'kill').mockReturnValue(true)
      vi.useFakeTimers()
      try {
        const appClose = vi.fn().mockResolvedValue(undefined)
        mockStartAppServer.mockResolvedValue({...mockAppServer({port: 3334}), close: appClose})

        await run()
        installedSignalHandler()('SIGINT')
        await vi.runAllTimersAsync()

        expect(killSpy).toHaveBeenCalledWith(process.pid, 'SIGINT')
        expect(appClose.mock.invocationCallOrder[0]).toBeLessThan(
          killSpy.mock.invocationCallOrder[0],
        )
      } finally {
        vi.useRealTimers()
        killSpy.mockRestore()
      }
    })

    test('force-exits after the grace period when teardown hangs', async () => {
      const killSpy = vi.spyOn(process, 'kill').mockReturnValue(true)
      vi.useFakeTimers()
      try {
        const hangingClose = vi.fn(() => new Promise<void>(() => {}))
        mockStartAppServer.mockResolvedValue({...mockAppServer({port: 3334}), close: hangingClose})

        await run()
        installedSignalHandler()('SIGTERM')
        await vi.advanceTimersByTimeAsync(5000)

        expect(hangingClose).toHaveBeenCalled()
        expect(killSpy).toHaveBeenCalledWith(process.pid, 'SIGTERM')
      } finally {
        vi.useRealTimers()
        killSpy.mockRestore()
      }
    })
  })
})
