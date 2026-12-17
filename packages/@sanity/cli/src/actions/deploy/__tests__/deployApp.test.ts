import {findBlueprintFile, readBlueprint} from '@sanity/blueprints/resolve'
import {type CoreAppManifest} from '@sanity/cli-build/_internal/manifest'
import {type CliConfig, type Output} from '@sanity/cli-core'
import {resolveTitleUpdate} from '@sanity/cli-test/mocks/cli-build/manifest'
import {getUpgradeNotice} from '@sanity/workbench-cli/notices'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {prepareResourceBindings} from '../../../server/resourceBindings.js'
import {
  createDeployment,
  updateUserApplication,
  type UserApplicationResolved,
} from '../../../services/userApplications.js'
import {createMockOutput} from '../../dev/__tests__/testHelpers.js'
import {type AspectSyncPlan} from '../../media/aspectSync/syncAspects.js'
import {
  deployApp,
  logAppDeployed,
  reportAspectSyncPlan,
  syncApplicationMetadata,
} from '../deployApp.js'
import {type DeployCheck, type DeployCheckReporter} from '../deployChecks.js'
import {findUserApplication} from '../findUserApplication.js'
import {resolveAppDeployTarget} from '../resolveDeployTarget.js'
import {type DeployAppOptions, type DeployFlags} from '../types.js'

vi.mock(
  import('@sanity/cli-build/_internal/manifest'),
  () => import('@sanity/cli-test/mocks/cli-build/manifest'),
)

vi.mock(import('@sanity/blueprints/resolve'), async () => ({
  findBlueprintFile: vi.fn(),
  readBlueprint: vi.fn(),
}))
vi.mock('@sanity/cli-core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sanity/cli-core')>()),
  getLocalPackageVersion: vi.fn(async () => '1.0.0'),
}))
vi.mock(import('@sanity/workbench-cli/notices'), async (importOriginal) => ({
  ...(await importOriginal()),
  getUpgradeNotice: vi.fn(async () => undefined),
}))
vi.mock('../../../services/userApplications.js', () => ({
  createDeployment: vi.fn(),
  updateUserApplication: vi.fn(),
}))
vi.mock('../../build/buildApp.js', () => ({buildApp: vi.fn()}))
vi.mock('../../../server/resourceBindings.js', () => ({prepareResourceBindings: vi.fn()}))
vi.mock('../checkDir.js', () => ({checkDir: vi.fn()}))
vi.mock('../findUserApplication.js', () => ({findUserApplication: vi.fn()}))
vi.mock(import('../resolveDeployTarget.js'), async (importOriginal) => ({
  ...(await importOriginal()),
  resolveAppDeployTarget: vi.fn(),
}))
vi.mock('@sanity/cli-core/ux', async () => import('@sanity/cli-test/mocks/cli-core/ux'))
vi.mock('tar', () => ({c: vi.fn(() => new Response('').body)}))

const mockOutput = () => ({log: vi.fn(), warn: vi.fn()}) as unknown as Output

describe('logAppDeployed', () => {
  test("updating prints the dashboard URL from the deployed app's organization", () => {
    const output = mockOutput()

    logAppDeployed({
      applicationId: 'app-1',
      cliConfig: {app: {organizationId: 'config-org'}, deployment: {appId: 'app-1'}} as CliConfig,
      created: false,
      organizationId: 'org-1',
      output,
      title: 'My App',
    })

    expect(output.log).toHaveBeenCalledWith(
      expect.stringContaining('Success! Application deployed to'),
    )
    expect(output.log).toHaveBeenCalledWith(
      expect.stringContaining('Updated the existing application.'),
    )
    expect(output.log).toHaveBeenCalledWith(expect.stringContaining('/@org-1/application/app-1'))
  })

  test.each([false, true])(
    'creating with createRequested=%s explains how to redeploy',
    (createRequested) => {
      const output = mockOutput()

      logAppDeployed({
        applicationId: 'app-2',
        cliConfig: {app: {organizationId: 'org-1'}} as CliConfig,
        created: true,
        createRequested,
        organizationId: 'org-1',
        output,
        title: 'New App',
      })

      const logged = vi
        .mocked(output.log)
        .mock.calls.map((call) => call[0])
        .join('\n')
      expect(logged).toContain('Created a new application.')
      expect(logged).toContain('Save `deployment.appId`')
      expect(logged.includes('omit --create')).toBe(createRequested)
      expect(logged).toContain("appId: 'app-2'")
    },
  )
})

function collectReports() {
  const reports: DeployCheck[] = []
  const reporter = {report: (check: DeployCheck) => reports.push(check)} as DeployCheckReporter
  return {reporter, reports}
}

describe('reportAspectSyncPlan', () => {
  const basePlan: AspectSyncPlan = {
    documents: [
      {_id: 'caption', _type: 'sanity.asset.aspect', definition: {}},
      {_id: 'notes', _type: 'sanity.asset.aspect', definition: {}},
    ],
    mediaLibraryId: 'library-1',
    notEvaluatedRulesByField: {},
    removedRulesByField: {},
    staleIds: [],
    strippedByField: {},
    validationErrorsByField: {},
  }

  test('reports the upserts as a pass and nothing else for a clean plan', () => {
    const {reporter, reports} = collectReports()

    reportAspectSyncPlan(reporter, basePlan)

    expect(reports).toEqual([
      {
        message: 'Will sync 2 aspect definitions to media library library-1',
        status: 'pass',
      },
    ])
  })

  test('reports deletions prominently as a warning naming every stale id', () => {
    const {reporter, reports} = collectReports()

    reportAspectSyncPlan(reporter, {...basePlan, staleIds: ['legacy', 'oldAspect']})

    const warning = reports.find((check) => check.status === 'warn')
    expect(warning?.message).toContain(
      'Will delete 2 stored aspect definitions with no matching config field: legacy, oldAspect',
    )
    expect(warning?.solution).toContain('aspects.<name> values on assets stay put')
    expect(warning?.solution).toContain('sanity media pull-aspects')
  })

  test('reports stripped non-serializable values without warning', () => {
    const {reporter, reports} = collectReports()

    reportAspectSyncPlan(reporter, {
      ...basePlan,
      strippedByField: {notes: ['definition.components', 'definition.validation']},
    })

    const stripped = reports.find((check) => check.message.includes('non-serializable'))
    expect(stripped?.status).toBe('pass')
    expect(stripped?.message).toContain('notes (definition.components, definition.validation)')
  })

  test('reports not evaluated validation paths without warning', () => {
    const {reporter, reports} = collectReports()

    reportAspectSyncPlan(reporter, {
      ...basePlan,
      notEvaluatedRulesByField: {copyright: ['copyright.holder'], notes: ['notes.text']},
    })

    const custom = reports.find((check) => check.message.includes('not evaluated'))
    expect(custom?.status).toBe('pass')
    expect(custom?.message).toContain('copyright.holder, notes.text')
  })

  test('warns about stored validation rules the deploy removes', () => {
    const {reporter, reports} = collectReports()

    reportAspectSyncPlan(reporter, {
      ...basePlan,
      removedRulesByField: {caption: ['caption'], notes: ['notes.text']},
    })

    const warning = reports.find((check) => check.status === 'warn')
    expect(warning?.message).toBe(
      'Will remove stored validation rules that the config no longer declares: caption, notes.text',
    )
    expect(warning?.solution).toContain('sanity media pull-aspects')
  })

  test('warns about fields whose validation could not be stored', () => {
    const {reporter, reports} = collectReports()

    reportAspectSyncPlan(reporter, {
      ...basePlan,
      validationErrorsByField: {caption: 'Rule builder exploded'},
    })

    const warning = reports.find((check) => check.status === 'warn')
    expect(warning?.message).toBe(
      'Validation rules could not be stored for caption (Rule builder exploded)',
    )
    expect(warning?.solution).toContain('only enforced in the Media Library app')
  })
})

describe('syncApplicationMetadata', () => {
  const baseApp = {
    dashboardStatus: 'default',
    id: 'app-1',
    organizationId: 'org-1',
    title: 'My App',
    type: 'coreApp',
  } as UserApplicationResolved

  afterEach(() => vi.clearAllMocks())

  test('does not PATCH when nothing changed', async () => {
    const result = await syncApplicationMetadata({
      application: baseApp,
      manifest: undefined,
      output: mockOutput(),
      visibility: 'default',
    })

    expect(updateUserApplication).not.toHaveBeenCalled()
    expect(result).toBe(baseApp)
  })

  test('treats an unset dashboardStatus as default, so visibility "default" is a no-op', async () => {
    await syncApplicationMetadata({
      application: {...baseApp, dashboardStatus: undefined} as UserApplicationResolved,
      manifest: undefined,
      output: mockOutput(),
      visibility: 'default',
    })

    expect(updateUserApplication).not.toHaveBeenCalled()
  })

  test('PATCHes only dashboardStatus when visibility changed', async () => {
    vi.mocked(updateUserApplication).mockResolvedValue({...baseApp, dashboardStatus: 'unlisted'})

    await syncApplicationMetadata({
      application: baseApp,
      manifest: undefined,
      output: mockOutput(),
      visibility: 'unlisted',
    })

    expect(updateUserApplication).toHaveBeenCalledWith({
      applicationId: 'app-1',
      appType: 'coreApp',
      body: {dashboardStatus: 'unlisted'},
    })
  })

  test('PATCHes only title when the manifest title changed', async () => {
    resolveTitleUpdate.mockReturnValueOnce({from: 'Original', to: 'Renamed'})
    vi.mocked(updateUserApplication).mockResolvedValue({...baseApp, title: 'Renamed'})

    await syncApplicationMetadata({
      application: baseApp,
      manifest: {title: 'Renamed', version: '1'} as CoreAppManifest,
      output: mockOutput(),
      visibility: undefined,
    })

    expect(updateUserApplication).toHaveBeenCalledWith({
      applicationId: 'app-1',
      appType: 'coreApp',
      body: {title: 'Renamed'},
    })
  })

  test('PATCHes both title and dashboardStatus in one call when both changed', async () => {
    resolveTitleUpdate.mockReturnValueOnce({from: 'Original', to: 'Renamed'})
    vi.mocked(updateUserApplication).mockResolvedValue({
      ...baseApp,
      dashboardStatus: 'unlisted',
      title: 'Renamed',
    })

    await syncApplicationMetadata({
      application: baseApp,
      manifest: {title: 'Renamed', version: '1'} as CoreAppManifest,
      output: mockOutput(),
      visibility: 'unlisted',
    })

    expect(updateUserApplication).toHaveBeenCalledTimes(1)
    expect(updateUserApplication).toHaveBeenCalledWith({
      applicationId: 'app-1',
      appType: 'coreApp',
      body: {dashboardStatus: 'unlisted', title: 'Renamed'},
    })
  })
})

const mockFindBlueprintFile = vi.mocked(findBlueprintFile)
const mockReadBlueprint = vi.mocked(readBlueprint)
const mockFindUserApplication = vi.mocked(findUserApplication)

const existingApp = {
  appHost: 'my-app',
  id: 'app-1',
  organizationId: 'org-1',
  title: 'My App',
  type: 'coreApp',
} as UserApplicationResolved

function deployOptions(flags: Partial<DeployFlags> = {}): DeployAppOptions {
  return {
    cliConfig: {app: {organizationId: 'org-1'}, deployment: {appId: 'app-1'}},
    flags: {build: true, json: false, ...flags},
    output: createMockOutput(),
    projectRoot: {directory: '/root', path: '/root/sanity.cli.ts'},
    sourceDir: '/root/dist',
  } as unknown as DeployAppOptions
}

test('deploys directly in classic mode from an app declared in a Blueprint', async () => {
  vi.clearAllMocks()
  mockFindUserApplication.mockResolvedValue(existingApp)
  const options = deployOptions()
  mockFindBlueprintFile.mockReturnValueOnce('/root/sanity.blueprint.ts')
  mockReadBlueprint.mockResolvedValueOnce({
    resources: [{name: 'app', root: '.', type: 'sanity.application'}],
  } as unknown as Awaited<ReturnType<typeof readBlueprint>>)

  await deployApp(options)

  expect(options.output.error).not.toHaveBeenCalled()
  expect(mockReadBlueprint).not.toHaveBeenCalled()
  expect(createDeployment).toHaveBeenCalledWith(expect.objectContaining({applicationId: 'app-1'}))
})

test('does not resolve resource bindings', async () => {
  // By design: deploys never resolve resource bindings. Brett replaces the bindings placeholder
  // in the uploaded bundle with the deployed Stack's IDs, see `extractTarballToStorage` in
  // https://github.com/sanity-io/brett/blob/1b0da597449e2a8e2cf50c0a4c03d41f1e217638/src/api/applications/shared/deploy.ts#L174-L200
  vi.clearAllMocks()
  mockFindUserApplication.mockResolvedValue(existingApp)

  await deployApp(deployOptions())

  expect(createDeployment).toHaveBeenCalled()
  expect(prepareResourceBindings).not.toHaveBeenCalled()
})

const upgradeNotice = {
  notice: {
    code: 'dashboard-app-upgrade-available' as const,
    docs: 'https://www.sanity.io/docs/dashboard-beta/migrate-an-app-sdk-app',
    fix: 'Move your config to defineApplication and run sanity deploy',
    message: 'Upgrade available for My App. Upgrade this app for better integration.',
  },
  text: '↑ Upgrade available for My App',
}

describe('deployApp (upgrade available)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockFindBlueprintFile.mockReset()
    mockReadBlueprint.mockReset()
    mockFindUserApplication.mockReset().mockResolvedValue(existingApp)
    vi.mocked(getUpgradeNotice).mockReset().mockResolvedValue(upgradeNotice)
  })

  test('names the app by the title the deploy renames it to', async () => {
    const renamed = {...existingApp, title: 'Catalog Admin'}
    resolveTitleUpdate.mockReturnValueOnce({from: 'My App', to: 'Catalog Admin'})
    vi.mocked(updateUserApplication).mockResolvedValue(renamed)
    const options = deployOptions()

    await deployApp(options)

    expect(getUpgradeNotice).toHaveBeenCalledWith(options.cliConfig, renamed)
  })

  test('a dry run does not read the Dashboard 2 preference', async () => {
    vi.mocked(resolveAppDeployTarget).mockResolvedValue({application: existingApp, type: 'found'})
    const options = deployOptions({'dry-run': true})

    await deployApp(options)

    expect(resolveAppDeployTarget).toHaveBeenCalled()
    expect(getUpgradeNotice).not.toHaveBeenCalled()
  })
})
