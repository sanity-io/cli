import {type CliConfig} from '@sanity/cli-core'
import {unstable_defineMediaLibrary} from '@sanity/workbench-cli'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {devAction} from '../devAction.js'
import {createBaseDevOptions, workbenchCliConfig} from './testHelpers.js'

const mockStartWorkbenchDev = vi.hoisted(() => vi.fn())
const mockWatchForWorkbenchOptIn = vi.hoisted(() => vi.fn())
const mockStartAppDevServer = vi.hoisted(() => vi.fn())
const mockStartStudioDevServer = vi.hoisted(() => vi.fn())
const mockGetSharedServerConfig = vi.hoisted(() => vi.fn())
const mockGetAppId = vi.hoisted(() => vi.fn())
const mockCheckForDeprecatedAppId = vi.hoisted(() => vi.fn())
const mockExtractCoreAppManifest = vi.hoisted(() => vi.fn())
const mockExtractStudioManifest = vi.hoisted(() => vi.fn())

vi.mock('@sanity/cli-build/_internal/manifest', () => ({
  extractCoreAppManifest: mockExtractCoreAppManifest,
}))
vi.mock('../../manifest/extractStudioManifest.js', () => ({
  extractStudioManifest: mockExtractStudioManifest,
}))

vi.mock('@sanity/workbench-cli/dev', () => ({
  startWorkbenchDev: mockStartWorkbenchDev,
  watchForWorkbenchOptIn: mockWatchForWorkbenchOptIn,
}))
vi.mock('../servers/startAppDevServer.js', () => ({startAppDevServer: mockStartAppDevServer}))
vi.mock('../servers/startStudioDevServer.js', () => ({
  startStudioDevServer: mockStartStudioDevServer,
}))
vi.mock('../../../util/getSharedServerConfig.js', () => ({
  getSharedServerConfig: mockGetSharedServerConfig,
}))
vi.mock('../../../util/appId.js', () => ({
  checkForDeprecatedAppId: mockCheckForDeprecatedAppId,
  getAppId: mockGetAppId,
}))

/** Minimal started app/studio dev server result. */
function mockServer({port = 3334}: {port?: number} = {}) {
  return {
    close: vi.fn().mockResolvedValue(undefined),
    server: {config: {server: {port}}},
    started: true,
    summary: {serverUrl: `http://localhost:${port}`},
  }
}

describe('devAction', () => {
  beforeEach(() => {
    mockGetSharedServerConfig.mockReturnValue({httpHost: 'localhost', httpPort: 3333})
    mockGetAppId.mockReturnValue(undefined)
    mockStartWorkbenchDev.mockResolvedValue({close: vi.fn().mockResolvedValue(undefined)})
    mockWatchForWorkbenchOptIn.mockReturnValue({close: vi.fn().mockResolvedValue(undefined)})
    mockStartStudioDevServer.mockResolvedValue(mockServer({port: 3333}))
    mockStartAppDevServer.mockResolvedValue(mockServer({port: 3333}))
  })

  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllEnvs()
  })

  describe('plain (non-workbench) projects', () => {
    test('starts the studio dev server, watches for the workbench opt-in, and returns its summary', async () => {
      const plain = mockServer({port: 3333})
      mockStartStudioDevServer.mockResolvedValue(plain)
      const watcherHandle = {close: vi.fn().mockResolvedValue(undefined)}
      mockWatchForWorkbenchOptIn.mockReturnValue(watcherHandle)

      const options = createBaseDevOptions()
      const result = await devAction(options)

      expect(mockStartStudioDevServer).toHaveBeenCalledWith(options)
      expect(mockStartWorkbenchDev).not.toHaveBeenCalled()
      expect(mockWatchForWorkbenchOptIn).toHaveBeenCalledWith(
        expect.objectContaining({closePlainServer: plain.close, workDir: '/tmp/sanity-project'}),
      )
      expect(result).toEqual({close: watcherHandle.close, summary: plain.summary})
    })

    test('starts the workbench with the opted-in config, re-deriving app mode from it', async () => {
      await devAction(createBaseDevOptions({isApp: false}))

      const {startWorkbench} = mockWatchForWorkbenchOptIn.mock.calls[0][0]
      const optedIn = workbenchCliConfig()
      await startWorkbench(optedIn)

      expect(mockStartWorkbenchDev).toHaveBeenCalledWith(
        expect.objectContaining({cliConfig: optedIn, isApp: true}),
      )
    })

    test('returns a no-op close when the app server reports an expected early exit', async () => {
      mockStartAppDevServer.mockResolvedValue({reason: 'missing-organization-id', started: false})

      const result = await devAction(createBaseDevOptions({isApp: true}))

      await expect(result.close()).resolves.toBeUndefined()
      expect(mockStartWorkbenchDev).not.toHaveBeenCalled()
      expect(mockWatchForWorkbenchOptIn).not.toHaveBeenCalled()
    })
  })

  describe('workbench projects', () => {
    test('delegates to startWorkbenchDev with the injected CLI-domain pieces', async () => {
      const orchestratorClose = vi.fn().mockResolvedValue(undefined)
      const summary = {serverUrl: 'http://localhost:3334'}
      mockStartWorkbenchDev.mockResolvedValue({close: orchestratorClose, summary})

      const result = await devAction(createBaseDevOptions({cliConfig: workbenchCliConfig()}))

      expect(mockStartStudioDevServer).not.toHaveBeenCalled()
      expect(mockWatchForWorkbenchOptIn).not.toHaveBeenCalled()
      expect(mockStartWorkbenchDev).toHaveBeenCalledWith(
        expect.objectContaining({
          cacheDir: expect.stringMatching(/\/vite$/),
          checkForDeprecatedAppId: expect.any(Function),
          extractManifest: expect.any(Function),
          httpHost: 'localhost',
          httpPort: 3333,
          isApp: false,
          reactStrictMode: expect.any(Boolean),
          startAppServer: expect.any(Function),
        }),
      )
      // The orchestrator's close is handed straight back.
      expect(result).toEqual({close: orchestratorClose, summary})
    })

    test.each([
      {extractor: mockExtractStudioManifest, isApp: false, kind: 'studio'},
      {extractor: mockExtractCoreAppManifest, isApp: true, kind: 'app'},
    ])('extracts the $kind manifest without a spinner', async ({extractor, isApp}) => {
      await devAction(createBaseDevOptions({cliConfig: workbenchCliConfig(), isApp}))
      const {extractManifest} = mockStartWorkbenchDev.mock.calls[0][0]

      await extractManifest({configPath: '/tmp/sanity.config.ts', workDir: '/tmp'})

      expect(extractor).toHaveBeenCalledWith(expect.objectContaining({silent: true}))
    })

    test("points the app manifest's icon at the URL the app server serves it from", async () => {
      await devAction(createBaseDevOptions({cliConfig: workbenchCliConfig(), isApp: true}))
      const {extractManifest} = mockStartWorkbenchDev.mock.calls[0][0]

      await extractManifest({
        configPath: '/tmp/sanity.cli.ts',
        iconUrl: 'http://localhost:3334/icon.png',
        workDir: '/tmp',
      })

      expect(mockExtractCoreAppManifest).toHaveBeenCalledWith(
        expect.objectContaining({iconUrl: 'http://localhost:3334/icon.png'}),
      )
    })

    test('passes isApp: true through for app mode', async () => {
      await devAction(createBaseDevOptions({cliConfig: workbenchCliConfig(), isApp: true}))

      expect(mockStartWorkbenchDev).toHaveBeenCalledWith(expect.objectContaining({isApp: true}))
    })

    test('the injected startAppServer dispatches to the studio server and forwards intent', async () => {
      await devAction(createBaseDevOptions({cliConfig: workbenchCliConfig()}))

      const {startAppServer} = mockStartWorkbenchDev.mock.calls[0][0]
      const config = workbenchCliConfig()
      await startAppServer({
        cliConfig: config,
        httpPort: 3334,
        isRestarting: true,
        quiet: true,
      })

      expect(mockStartStudioDevServer).toHaveBeenCalledWith(
        expect.objectContaining({
          cliConfig: config,
          httpPort: 3334,
          isRestarting: true,
          quiet: true,
        }),
      )
    })

    test('the injected startAppServer dispatches to the app server in app mode', async () => {
      await devAction(createBaseDevOptions({cliConfig: workbenchCliConfig(), isApp: true}))

      const {startAppServer} = mockStartWorkbenchDev.mock.calls[0][0]
      await startAppServer({cliConfig: workbenchCliConfig(), httpPort: 3334, quiet: true})

      expect(mockStartAppDevServer).toHaveBeenCalledWith(
        expect.objectContaining({httpPort: 3334, quiet: true}),
      )
    })
  })

  describe('workbench config-only projects (media library)', () => {
    // A media library is a branded config, not an app. It's config-only and
    // needs the workbench to render it, so `sanity dev` must delegate to
    // startWorkbenchDev — not fall through to a plain studio/app server.
    test('delegates a media-library config to startWorkbenchDev', async () => {
      const cliConfig = {
        app: unstable_defineMediaLibrary({organizationId: 'org-123'}),
      } as unknown as CliConfig

      await devAction(createBaseDevOptions({cliConfig}))

      expect(mockStartWorkbenchDev).toHaveBeenCalled()
      expect(mockStartStudioDevServer).not.toHaveBeenCalled()
    })
  })

  describe('workbench remote', () => {
    // devAction no longer special-cases the remote: every workbench app routes to
    // startWorkbenchDev, which runs the remote (it can't render itself) as a plain
    // server internally.
    test('still routes to startWorkbenchDev with the remote flag set', async () => {
      vi.stubEnv('SANITY_INTERNAL_IS_WORKBENCH_REMOTE', 'true')

      await devAction(createBaseDevOptions({cliConfig: workbenchCliConfig(), isApp: true}))

      expect(mockStartWorkbenchDev).toHaveBeenCalled()
    })
  })
})
