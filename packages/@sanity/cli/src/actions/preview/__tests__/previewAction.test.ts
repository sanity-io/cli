import {type CliConfig} from '@sanity/cli-core'
import {defineDashboard, unstable_defineMediaLibrary} from '@sanity/workbench-cli'
import {getUpgradeNotice} from '@sanity/workbench-cli/notices'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {prepareResourceBindings} from '../../../server/resourceBindings.js'
import {createMockOutput, workbenchCliConfig} from '../../dev/__tests__/testHelpers.js'
import {previewAction} from '../previewAction.js'

const mockStartWorkbenchPreview = vi.hoisted(() => vi.fn())
const mockStartPreviewServer = vi.hoisted(() => vi.fn())
const mockGetPreviewServerConfig = vi.hoisted(() => vi.fn())
const mockCheckForDeprecatedAppId = vi.hoisted(() => vi.fn())
const mockExtractCoreAppManifest = vi.hoisted(() => vi.fn())

vi.mock(import('@sanity/cli-build/_internal/manifest'), async (importOriginal) => ({
  ...(await importOriginal()),
  extractCoreAppManifest: mockExtractCoreAppManifest,
}))

// The workbench orchestration lives in workbench-cli and is imported lazily —
// mock the single entry the action delegates to.
vi.mock('@sanity/workbench-cli/preview', () => ({
  startWorkbenchPreview: mockStartWorkbenchPreview,
}))
vi.mock('../../../server/previewServer.js', () => ({startPreviewServer: mockStartPreviewServer}))
vi.mock('../../../server/resourceBindings.js', () => ({prepareResourceBindings: vi.fn()}))
vi.mock('../getPreviewServerConfig.js', () => ({
  getPreviewServerConfig: mockGetPreviewServerConfig,
}))
vi.mock(import('@sanity/workbench-cli/notices'), async (importOriginal) => ({
  ...(await importOriginal()),
  getUpgradeNotice: vi.fn(async () => undefined),
}))
vi.mock('../../../util/appId.js', () => ({
  checkForDeprecatedAppId: mockCheckForDeprecatedAppId,
}))

function options(overrides: Partial<Parameters<typeof previewAction>[0]> = {}) {
  return {
    cliConfig: {} as CliConfig,
    flags: {blueprints: true, host: undefined, json: undefined, port: undefined},
    outDir: '/tmp/project/dist',
    output: createMockOutput(),
    workDir: '/tmp/project',
    ...overrides,
  }
}

describe('previewAction', () => {
  beforeEach(() => {
    mockGetPreviewServerConfig.mockReturnValue({
      httpHost: 'localhost',
      httpPort: 3333,
      root: '/tmp/project/dist',
      workDir: '/tmp/project',
    })
    mockStartPreviewServer.mockResolvedValue({close: vi.fn(), urls: {local: [], network: []}})
    mockStartWorkbenchPreview.mockResolvedValue({close: vi.fn().mockResolvedValue(undefined)})
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  test('serves a plain build with the static preview server and never delegates to the workbench', async () => {
    await previewAction(options())

    expect(mockStartPreviewServer).toHaveBeenCalled()
    expect(mockStartWorkbenchPreview).not.toHaveBeenCalled()
  })

  test('prints the upgrade notice after the preview server starts', async () => {
    const upgrade = {
      notice: {
        code: 'dashboard-app-upgrade-available' as const,
        docs: 'https://www.sanity.io/docs/dashboard-beta/migrate-an-app-sdk-app',
        fix: 'Move your config to defineApplication and run sanity deploy',
        message: 'Upgrade available for Product Catalog. Upgrade this app for better integration.',
      },
      text: '↑ Upgrade available for Product Catalog',
    }
    vi.mocked(getUpgradeNotice).mockResolvedValueOnce(upgrade)
    const output = createMockOutput()

    await previewAction(
      options({
        cliConfig: {app: {organizationId: 'org-1', title: 'Product Catalog'}} as CliConfig,
        output,
      }),
    )

    expect(output.log).toHaveBeenLastCalledWith(upgrade.text)
  })

  test('delegates a media library config to startWorkbenchPreview', async () => {
    await previewAction(
      options({
        cliConfig: {app: unstable_defineMediaLibrary({organizationId: 'org-1'})} as CliConfig,
      }),
    )

    expect(mockStartWorkbenchPreview).toHaveBeenCalled()
    expect(mockStartPreviewServer).not.toHaveBeenCalled()
  })

  test('delegates a dashboard configuration to startWorkbenchPreview', async () => {
    await previewAction(
      options({
        cliConfig: {
          app: defineDashboard({organizationId: 'org-1', src: './src/dashboard.ts'}),
        } as CliConfig,
      }),
    )

    expect(mockStartWorkbenchPreview).toHaveBeenCalled()
    expect(mockStartPreviewServer).not.toHaveBeenCalled()
  })

  test('delegates a workbench app to startWorkbenchPreview with the injected CLI-domain pieces', async () => {
    const previewClose = vi.fn().mockResolvedValue(undefined)
    mockStartWorkbenchPreview.mockResolvedValue({close: previewClose})

    const result = await previewAction(options({cliConfig: workbenchCliConfig()}))

    expect(mockStartPreviewServer).not.toHaveBeenCalled()
    expect(mockStartWorkbenchPreview).toHaveBeenCalledWith(
      expect.objectContaining({
        cacheDir: expect.stringMatching(/\/vite$/),
        checkForDeprecatedAppId: expect.any(Function),
        extractManifest: expect.any(Function),
        httpHost: 'localhost',
        httpPort: 3333,
        // Derived inside the workbench branch via determineIsApp, not passed in.
        isApp: true,
        outDir: '/tmp/project/dist',
        reactStrictMode: expect.any(Boolean),
      }),
    )
    expect(result.close).toBe(previewClose)
  })

  test('hands the resource bindings to the workbench manifest worker in Blueprints mode', async () => {
    const onStackResolved = vi.fn()
    await previewAction(
      options({blueprintMode: 'blueprints', cliConfig: workbenchCliConfig(), onStackResolved}),
    )

    expect(prepareResourceBindings).toHaveBeenCalledWith('/tmp/project', {
      blueprintDirectory: undefined,
      onStackResolved,
    })
    expect(mockStartWorkbenchPreview).toHaveBeenCalled()
  })

  test('resolves no resource bindings for a workbench app in classic mode', async () => {
    await previewAction(options({blueprintMode: 'classic', cliConfig: workbenchCliConfig()}))

    expect(prepareResourceBindings).not.toHaveBeenCalled()
    expect(mockStartWorkbenchPreview).toHaveBeenCalled()
  })

  test('resolves no resource bindings for a plain build, which already holds them', async () => {
    await previewAction(options({blueprintMode: 'blueprints'}))

    expect(prepareResourceBindings).not.toHaveBeenCalled()
    expect(mockStartPreviewServer).toHaveBeenCalled()
  })

  test("points the app manifest's icon at the URL the preview serves it from", async () => {
    await previewAction(options({cliConfig: workbenchCliConfig()}))
    const {extractManifest} = mockStartWorkbenchPreview.mock.calls[0][0]

    await extractManifest({
      configPath: '/tmp/project/sanity.cli.ts',
      iconUrl: 'http://localhost:3334/public/icon.png',
      workDir: '/tmp/project',
    })

    expect(mockExtractCoreAppManifest).toHaveBeenCalledWith({
      iconUrl: 'http://localhost:3334/public/icon.png',
      workDir: '/tmp/project',
    })
  })
})
