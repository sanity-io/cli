import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {styleText} from 'node:util'

import {afterEach, beforeEach, describe, expect, onTestFinished, test, vi} from 'vitest'

import {buildAppId} from '../../../appId.js'
import {definePanelView} from '../../../contract.js'
import {defineDashboard, unstable_defineMediaLibrary} from '../../../defineApp.js'
import {resolveWorkbenchApp} from '../../../resolveWorkbenchApp.js'
import {
  createMockOutput,
  mockWorkbenchServer,
  workbenchApp,
  workbenchCliConfig,
} from '../../dev/__tests__/devTestHelpers.js'
import {registerDevServer} from '../../dev/registry.js'
import {startWorkbenchPreview, type StartWorkbenchPreviewOptions} from '../startWorkbenchPreview.js'

const mockStartWorkbenchDevServer = vi.hoisted(() => vi.fn())
const mockServeBuiltApplication = vi.hoisted(() => vi.fn())
const mockFindProjectRoot = vi.hoisted(() => vi.fn())
const mockReadFile = vi.hoisted(() => vi.fn())
const mockFetchDevSummaryDetails = vi.hoisted(() => vi.fn())

// A fresh in-memory `node:fs` for this file (see dev/__tests__/fsMock.ts): own
// state per file, reset per test, so the real `registerDevServer` runs with no
// disk I/O and tests assert the persisted registry manifest.
const fsMock = await vi.hoisted(async () =>
  (await import('../../dev/__tests__/fsMock.js')).createFsMock(),
)

const mockGetSanityDataDir = vi.hoisted(() => vi.fn())

vi.mock('node:fs', () => fsMock.module)
vi.mock('node:fs/promises', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:fs/promises')>()),
  readFile: mockReadFile,
}))
vi.mock('@sanity/cli-core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sanity/cli-core')>()),
  findProjectRoot: mockFindProjectRoot,
  getSanityDataDir: mockGetSanityDataDir,
}))
// Liveness is a mocked seam so read-back keeps our freshly written entry
// (exercised for real in processLiveness.test.ts).
vi.mock('../../dev/processLiveness.js', () => ({
  __resetStartTimeCacheForTesting: vi.fn(),
  getProcessStartTime: vi.fn(() => undefined),
  isOurProcess: vi.fn((pid: number) => pid === process.pid),
}))
vi.mock('../../dev/startWorkbenchDevServer.js', () => ({
  startWorkbenchDevServer: mockStartWorkbenchDevServer,
}))
vi.mock('../serveBuiltApplication.js', () => ({serveBuiltApplication: mockServeBuiltApplication}))
vi.mock('../../dev/devSummary.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../dev/devSummary.js')>()),
  fetchDevSummaryDetails: mockFetchDevSummaryDetails,
}))

const mockExtractManifest = vi.hoisted(() => vi.fn())
const mockCheckForDeprecatedAppId = vi.hoisted(() => vi.fn())

const DATA_DIR = '/tmp/sanity-data'
const manifestPath = () => join(DATA_DIR, 'dev-servers', `${process.pid}.json`)

/** The manifest the registry persisted for this process — what the workbench reads. */
const readManifest = () => JSON.parse(fsMock.files.get(manifestPath())!)

const urlRow = (url: string) =>
  expect.stringContaining(`    URL           ${styleText(['blue', 'underline'], url)}\n`)

function run(overrides: Partial<StartWorkbenchPreviewOptions> = {}) {
  return startWorkbenchPreview({
    cacheDir: '/tmp/sanity-project/.sanity/vite',
    checkForDeprecatedAppId: mockCheckForDeprecatedAppId,
    cliConfig: workbenchCliConfig(),
    extractManifest: mockExtractManifest,
    httpHost: 'localhost',
    httpPort: 3333,
    isApp: true,
    outDir: '/tmp/sanity-project/dist',
    output: createMockOutput(),
    reactStrictMode: false,
    workDir: '/tmp/sanity-project',
    ...overrides,
  })
}

describe('startWorkbenchPreview', () => {
  beforeEach(() => {
    fsMock.reset()
    mockGetSanityDataDir.mockReturnValue(DATA_DIR)
    mockStartWorkbenchDevServer.mockResolvedValue(mockWorkbenchServer())
    mockServeBuiltApplication.mockResolvedValue({
      close: vi.fn().mockResolvedValue(undefined),
      host: 'localhost',
      port: 3334,
    })
    mockFindProjectRoot.mockResolvedValue({path: '/tmp/sanity-project/sanity.cli.ts'})
    mockExtractManifest.mockResolvedValue({title: 'Test App'})
    mockFetchDevSummaryDetails.mockResolvedValue({
      deployment: {createdAt: '2026-05-12T10:00:00.000Z', deployedBy: 'Jules'},
      organizationName: 'Acme',
    })
    // Default: no id file in the build output, so start falls back to the hash.
    mockReadFile.mockRejectedValue(Object.assign(new Error('ENOENT'), {code: 'ENOENT'}))
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  describe('port coordination', () => {
    test('serves the build on the next port when the workbench claims the configured one', async () => {
      await run()

      expect(mockServeBuiltApplication).toHaveBeenCalledWith(
        expect.objectContaining({httpPort: 3334}),
      )
    })

    test('serves the build on the configured port when no workbench runs', async () => {
      mockStartWorkbenchDevServer.mockResolvedValue(
        mockWorkbenchServer({workbenchAvailable: false}),
      )

      await run()

      expect(mockServeBuiltApplication).toHaveBeenCalledWith(
        expect.objectContaining({httpPort: 3333}),
      )
    })

    test('runs the workbench shell in preview mode', async () => {
      await run()

      expect(mockStartWorkbenchDevServer).toHaveBeenCalledWith(
        expect.objectContaining({reactStrictMode: false}),
      )
    })
  })

  describe('registration', () => {
    test('checks the deprecated app id, then registers the built remote with its manifest', async () => {
      await run()

      const appId = await buildAppId(resolveWorkbenchApp(workbenchCliConfig())!)

      expect(mockCheckForDeprecatedAppId).toHaveBeenCalled()
      expect(mockExtractManifest).toHaveBeenCalledWith({
        applicationId: appId,
        configPath: '/tmp/sanity-project/sanity.cli.ts',
        workDir: '/tmp/sanity-project',
      })
      expect(readManifest()).toMatchObject({
        host: 'localhost',
        // `start` advertises the build id (matching the bundle), not host-port.
        id: appId,
        manifest: {title: 'Test App'},
        organizationId: 'org-123',
        port: 3334,
        slug: 'test-app',
        type: 'coreApp',
        visibility: 'default',
      })
    })

    test('registers a media library config build under its app type', async () => {
      await run({
        cliConfig: workbenchCliConfig({
          app: unstable_defineMediaLibrary({organizationId: 'org-1'}),
        }),
      })

      expect(readManifest()).toMatchObject({
        configs: [{appType: 'media-library', fields: [], moduleName: 'media-library'}],
        id: 'config:media-library',
        organizationId: 'org-1',
      })
    })

    test('registers a dashboard configuration build under "config:dashboard", without an application id', async () => {
      await run({
        cliConfig: workbenchCliConfig({
          app: defineDashboard({organizationId: 'org-1', src: './src/dashboard.ts'}),
          deployment: {appId: 'app_deployed_id'},
        }),
      })

      const manifest = readManifest()
      expect(manifest).toMatchObject({
        id: 'config:dashboard',
        organizationId: 'org-1',
        port: 3334,
        type: 'coreApp',
      })
      expect(manifest.configs).toStrictEqual([
        {
          appType: 'dashboard',
          id: expect.any(String),
          moduleName: 'dashboard',
          src: './src/dashboard.ts',
          version: '1',
        },
      ])
      expect(manifest).not.toHaveProperty('applicationId')
    })

    test('refuses a dashboard configuration its organization already serves', async () => {
      registerDevServer({
        configs: [],
        host: 'localhost',
        id: 'config:dashboard',
        organizationId: 'org-1',
        port: 3336,
        type: 'coreApp',
        workDir: '/tmp/other-project',
      })

      await expect(
        run({
          cliConfig: workbenchCliConfig({
            app: defineDashboard({organizationId: 'org-1', src: './src/dashboard.ts'}),
          }),
        }),
      ).rejects.toThrow(
        'The dashboard configuration is already served by the dev server in /tmp/other-project on port 3336',
      )
      expect(mockStartWorkbenchDevServer).not.toHaveBeenCalled()
    })

    test('names an app the dev server already serves by its slug, not its build id', async () => {
      registerDevServer({
        applicationId: 'app_deployed_id',
        host: 'localhost',
        id: 'test-app',
        organizationId: 'org-123',
        port: 3336,
        slug: 'test-app',
        type: 'coreApp',
        workDir: '/tmp/other-project',
      })

      await expect(
        run({cliConfig: workbenchCliConfig({deployment: {appId: 'app_deployed_id'}})}),
      ).rejects.toThrow(
        '"test-app" is already served by the dev server in /tmp/other-project on port 3336',
      )
    })

    test('registers the identity declared in defineApplication, as dev does', async () => {
      await run({
        cliConfig: workbenchCliConfig({
          app: workbenchApp({isSingleton: true, name: 'drop-desk', visibility: 'unlisted'}),
        }),
      })

      expect(readManifest()).toMatchObject({
        name: 'drop-desk',
        reference: 'sanity/drop-desk',
        slug: 'test-app',
        visibility: 'unlisted',
      })
    })

    test('registers the deployed application the build stands in for, beside the id the build inlined', async () => {
      mockReadFile.mockResolvedValue('app_deployed_id\n')

      await run({
        cliConfig: workbenchCliConfig({deployment: {appId: 'v27rvqtlp3lmdvcln6ey3lro'}}),
      })

      expect(readManifest()).toMatchObject({
        applicationId: 'v27rvqtlp3lmdvcln6ey3lro',
        id: 'app_deployed_id',
      })
    })

    test("serves the app's and views' icons from the project, and points the registry at them", async () => {
      const workDir = await mkdtemp(join(tmpdir(), 'preview-icon-'))
      onTestFinished(() => rm(workDir, {force: true, recursive: true}))
      await mkdir(join(workDir, 'public'))
      await writeFile(join(workDir, 'public', 'icon.png'), 'png bytes')
      await writeFile(join(workDir, 'public', 'panel.png'), 'png bytes')
      const image = Buffer.from('png bytes')
      mockReadFile.mockImplementation(async (path: string) => {
        if (path.endsWith('.png')) return image
        throw Object.assign(new Error('ENOENT'), {code: 'ENOENT'})
      })
      // Non-strict ports: the build is served on whichever port was free.
      mockServeBuiltApplication.mockResolvedValue({
        close: vi.fn().mockResolvedValue(undefined),
        host: 'localhost',
        port: 4001,
      })

      await run({
        cliConfig: workbenchCliConfig({
          app: workbenchApp({
            icon: './public/icon.png',
            views: [
              definePanelView({
                icon: './public/panel.png',
                name: 'inbox',
                src: './src/Inbox.tsx',
                title: 'Inbox',
              }),
            ],
          }),
        }),
        workDir,
      })

      expect(mockServeBuiltApplication).toHaveBeenCalledWith(
        expect.objectContaining({
          icons: [
            expect.objectContaining({contentType: 'image/png', image, path: '/public/icon.png'}),
            expect.objectContaining({contentType: 'image/png', image, path: '/public/panel.png'}),
          ],
        }),
      )
      expect(mockExtractManifest).toHaveBeenCalledWith(
        expect.objectContaining({iconUrl: 'http://localhost:4001/public/icon.png'}),
      )
      expect(readManifest().interfaces).toContainEqual(
        expect.objectContaining({
          metadata: {icon: 'http://localhost:4001/public/panel.png'},
          name: 'inbox',
        }),
      )
    })

    test("serves a studio's view icons, and leaves its app icon unused", async () => {
      const workDir = await mkdtemp(join(tmpdir(), 'preview-studio-icon-'))
      onTestFinished(() => rm(workDir, {force: true, recursive: true}))
      await mkdir(join(workDir, 'public'))
      await writeFile(join(workDir, 'public', 'panel.png'), 'png bytes')
      mockReadFile.mockImplementation(async (path: string) => {
        if (path.endsWith('.png')) return Buffer.from('png bytes')
        throw Object.assign(new Error('ENOENT'), {code: 'ENOENT'})
      })
      mockServeBuiltApplication.mockResolvedValue({
        close: vi.fn().mockResolvedValue(undefined),
        host: 'localhost',
        port: 4001,
      })

      await run({
        cliConfig: workbenchCliConfig({
          app: workbenchApp({
            icon: './public/missing.png',
            views: [
              definePanelView({
                icon: './public/panel.png',
                name: 'inbox',
                src: './src/Inbox.tsx',
                title: 'Inbox',
              }),
            ],
          }),
        }),
        isApp: false,
        workDir,
      })

      expect(mockServeBuiltApplication).toHaveBeenCalledWith(
        expect.objectContaining({
          icons: [expect.objectContaining({path: '/public/panel.png'})],
        }),
      )
      expect(mockExtractManifest).toHaveBeenCalledWith(
        expect.objectContaining({iconUrl: undefined}),
      )
      expect(readManifest().interfaces).toContainEqual(
        expect.objectContaining({
          metadata: {icon: 'http://localhost:4001/public/panel.png'},
          name: 'inbox',
        }),
      )
    })

    test('registers a studio build as a studio', async () => {
      await run({isApp: false})

      expect(readManifest().type).toBe('studio')
    })

    test('advertises the id the build inlined, so a deploy build (API id) still matches', async () => {
      // A deploy build carries the applications-API id, which start can't recompute.
      mockReadFile.mockResolvedValue('app_deployed_id\n')

      await run()

      expect(mockExtractManifest).toHaveBeenCalledWith(
        expect.objectContaining({applicationId: 'app_deployed_id'}),
      )
      expect(readManifest().id).toBe('app_deployed_id')
    })
  })

  describe('teardown', () => {
    test('tears down the workbench and re-throws when the build cannot be served', async () => {
      const workbench = mockWorkbenchServer()
      mockStartWorkbenchDevServer.mockResolvedValue(workbench)
      const serveError = new Error('build not found')
      mockServeBuiltApplication.mockRejectedValue(serveError)

      const thrown = await run().catch((err) => err)

      expect(thrown).toBe(serveError)
      expect(workbench.close).toHaveBeenCalled()
      // Serving failed before registration, so the registry never gained an entry.
      expect(fsMock.files.has(manifestPath())).toBe(false)
    })

    test('tears down both servers and re-throws when registration fails', async () => {
      const workbench = mockWorkbenchServer()
      const remoteClose = vi.fn().mockResolvedValue(undefined)
      mockStartWorkbenchDevServer.mockResolvedValue(workbench)
      mockServeBuiltApplication.mockResolvedValue({
        close: remoteClose,
        host: 'localhost',
        port: 3334,
      })
      const registrationError = new Error('registry write failed')
      fsMock.module.writeFileSync.mockImplementationOnce(() => {
        throw registrationError
      })

      const thrown = await run().catch((err) => err)

      expect(thrown).toBe(registrationError)
      expect(workbench.close).toHaveBeenCalled()
      expect(remoteClose).toHaveBeenCalled()
    })

    test('close releases the registration and both servers', async () => {
      const workbench = mockWorkbenchServer()
      const remoteClose = vi.fn().mockResolvedValue(undefined)
      mockStartWorkbenchDevServer.mockResolvedValue(workbench)
      mockServeBuiltApplication.mockResolvedValue({
        close: remoteClose,
        host: 'localhost',
        port: 3334,
      })

      const {close} = await run()
      expect(fsMock.files.has(manifestPath())).toBe(true)

      await close()

      // Releasing removes the registry entry so the workbench drops the server.
      expect(fsMock.files.has(manifestPath())).toBe(false)
      expect(remoteClose).toHaveBeenCalled()
      expect(workbench.close).toHaveBeenCalled()
    })
  })

  describe('URL announcement', () => {
    test('prints the organization, app, and local build version in the summary', async () => {
      const output = createMockOutput()
      await run({output})

      expect(output.log).toHaveBeenCalledWith(expect.stringContaining('Sanity Dashboard ready in'))
      expect(output.log).toHaveBeenCalledWith(expect.stringContaining('Organization  Acme'))
      expect(output.log).toHaveBeenCalledWith(expect.stringContaining('App           Test App'))
      expect(output.log).toHaveBeenCalledWith(
        expect.stringContaining(
          `Version       local build ${styleText('dim', '· deployed May 12, 2026 by Jules')}`,
        ),
      )
    })

    test('looks up the deployed version by `deployment.appId`, not the id the build inlined', async () => {
      mockReadFile.mockResolvedValue('app_build_hash\n')

      await run({
        cliConfig: workbenchCliConfig({
          app: workbenchApp({entry: './src/App.tsx'}),
          deployment: {appId: 'app_deployed_id'},
        }),
      })

      expect(mockFetchDevSummaryDetails).toHaveBeenCalledWith({
        idOrSlug: 'app_deployed_id',
        organizationId: 'org-123',
      })
    })

    test('links straight to a studio build in the Dashboard', async () => {
      const output = createMockOutput()
      await run({isApp: false, output})

      expect(output.log).toHaveBeenCalledWith(urlRow('http://localhost:3333/studios/test-app'))
    })

    test('links to an app build at its slug, not the id the build inlined', async () => {
      mockReadFile.mockResolvedValue('app_build_hash\n')
      const output = createMockOutput()

      await run({
        cliConfig: workbenchCliConfig({
          app: workbenchApp({entry: './src/App.tsx'}),
          deployment: {appId: 'app_deployed_id'},
        }),
        output,
      })

      expect(output.log).toHaveBeenCalledWith(urlRow('http://localhost:3333/applications/test-app'))
    })

    test('links to the Dashboard root for a dashboard configuration build', async () => {
      const output = createMockOutput()
      await run({
        cliConfig: workbenchCliConfig({
          app: defineDashboard({organizationId: 'org-1', src: './src/dashboard.ts'}),
        }),
        output,
      })

      expect(output.log).toHaveBeenCalledWith(urlRow('http://localhost:3333'))
    })

    test('links to the Dashboard root when the app build has no app view', async () => {
      const output = createMockOutput()
      await run({output})

      expect(output.log).toHaveBeenCalledWith(urlRow('http://localhost:3333'))
    })

    test('shows the existing lock host, not the caller host', async () => {
      mockStartWorkbenchDevServer.mockResolvedValue(mockWorkbenchServer({httpHost: 'mydev.local'}))
      const output = createMockOutput()

      await run({output})

      expect(output.log).toHaveBeenCalledWith(expect.stringContaining('mydev.local:3333'))
    })

    test('announces the build URL directly when no workbench runs', async () => {
      mockStartWorkbenchDevServer.mockResolvedValue(
        mockWorkbenchServer({workbenchAvailable: false}),
      )
      mockServeBuiltApplication.mockResolvedValue({
        close: vi.fn().mockResolvedValue(undefined),
        host: 'localhost',
        port: 3333,
      })
      const output = createMockOutput()

      await run({output})

      expect(output.log).toHaveBeenCalledWith(expect.stringContaining('http://localhost:3333'))
    })
  })

  describe('signals', () => {
    test('registers signal handlers and removes them on close', async () => {
      const sigintBefore = process.listenerCount('SIGINT')

      const {close} = await run()
      expect(process.listenerCount('SIGINT')).toBe(sigintBefore + 1)

      await close()
      expect(process.listenerCount('SIGINT')).toBe(sigintBefore)
    })
  })
})
