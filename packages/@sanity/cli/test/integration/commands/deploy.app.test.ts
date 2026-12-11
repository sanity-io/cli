import {mkdir, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {extractCoreAppManifest} from '@sanity/cli-build/_internal/manifest'
import {exitCodes} from '@sanity/cli-core'
import {confirm, input, select} from '@sanity/cli-core/ux'
import {mockApi, testCommand, testFixture} from '@sanity/cli-test'
import {defineApplication, definePanelView} from '@sanity/workbench-cli'
import {confirmDashboard2Replacement} from '@sanity/workbench-cli/deploy'
import {cleanAll, pendingMocks} from 'nock'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {buildApp} from '../../../src/actions/build/buildApp.js'
import {checkDir} from '../../../src/actions/deploy/checkDir.js'
import {DeployCommand} from '../../../src/commands/deploy.js'
import {USER_APPLICATIONS_API_VERSION} from '../../../src/services/userApplications.js'
import {dirIsEmptyOrNonExistent} from '../../../src/util/dirIsEmptyOrNonExistent.js'
import {
  APPLICATIONS_API_VERSION,
  toApplicationsApiApplication,
  toApplicationsApiList,
} from '../../helpers/applicationsApi.js'

const mockGetLocalPackageVersion = vi.hoisted(() => vi.fn())
const mockReadBuiltManifest = vi.hoisted(() => vi.fn())
const mockCreateCoreApp = vi.hoisted(() => vi.fn())
const mockDeployWorkbenchApp = vi.hoisted(() => vi.fn())
const mockListApplications = vi.hoisted(() => vi.fn())

vi.mock(import('@sanity/cli-build/_internal/manifest'), async (importOriginal) => ({
  ...(await importOriginal()),
  extractCoreAppManifest: vi.fn(),
}))

vi.mock('@sanity/cli-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sanity/cli-core')>()
  return {
    ...actual,
    getLocalPackageVersion: mockGetLocalPackageVersion,
  }
})

vi.mock('../../../src/actions/build/buildApp.js', () => ({
  buildApp: vi.fn(),
}))

vi.mock('../../../src/actions/deploy/checkDir.js', () => ({
  checkDir: vi.fn(),
}))

vi.mock(import('@sanity/workbench-cli/build'), async (importOriginal) => ({
  ...(await importOriginal()),
  readBuiltManifest: mockReadBuiltManifest,
}))

vi.mock(import('@sanity/workbench-cli/deploy'), async (importOriginal) => ({
  ...(await importOriginal()),
  confirmDashboard2Replacement: vi.fn(),
  createCoreApp: mockCreateCoreApp,
  deployWorkbenchApp: mockDeployWorkbenchApp,
  listApplications: mockListApplications,
}))

vi.mock(import('@sanity/cli-core/ux'), async (importOriginal) => ({
  ...(await importOriginal()),
  confirm: vi.fn(),
  input: vi.fn(),
  select: vi.fn(),
}))

vi.mock('../../../src/util/dirIsEmptyOrNonExistent.js', () => ({
  dirIsEmptyOrNonExistent: vi.fn(() => true),
}))

vi.mock('tar', () => ({
  c: vi.fn(() => new Response('').body),
}))

const mockSelect = vi.mocked(select)
const mockConfirm = vi.mocked(confirm)
const mockInput = vi.mocked(input)
const mockCheckDir = vi.mocked(checkDir)
const mockDirIsEmptyOrNonExistent = vi.mocked(dirIsEmptyOrNonExistent)
const mockBuildApp = vi.mocked(buildApp)
const mockExtractCoreAppManifest = vi.mocked(extractCoreAppManifest)

const appId = 'app-id'
const organizationId = 'org-id'
const previousExitCode = process.exitCode

const defaultMocks = {
  cliConfig: {
    app: {
      organizationId,
    },
    deployment: {
      appId,
    },
  },
  // Deploy treats a non-interactive terminal as unattended; these tests exercise
  // the interactive flows, so mark them interactive.
  isInteractive: true,
}

async function redeployExisting(app: ReturnType<typeof defineApplication>, args: string[]) {
  const cwd = await testFixture('basic-app')
  process.cwd = () => cwd
  mockApi({apiVersion: 'vX', uri: '/applications/app_existing'}).reply(200, {
    id: 'app_existing',
    organizationId,
    slug: 'drop-desk-host',
    title: 'Workbench App',
    type: 'coreApp',
  })
  return testCommand(DeployCommand, args, {
    config: {root: cwd},
    mocks: {cliConfig: {app, deployment: {appId: 'app_existing'}}},
  })
}

/** Runs the real check against an existing app deployed for the previous Dashboard. */
async function replaceLegacyApp(args: string[]) {
  const cwd = await testFixture('basic-app')
  process.cwd = () => cwd
  const actual = await vi.importActual<typeof import('@sanity/workbench-cli/deploy')>(
    '@sanity/workbench-cli/deploy',
  )
  vi.mocked(confirmDashboard2Replacement).mockImplementationOnce(
    actual.confirmDashboard2Replacement,
  )
  const legacyApp = {
    id: 'app_existing',
    isLegacy: true,
    organizationId,
    slug: 'drop-desk-old',
    title: 'Workbench App',
    type: 'coreApp',
  }
  // Read once by the target check and once by the replacement check.
  mockApi({apiVersion: 'vX', uri: '/applications/app_existing'}).times(2).reply(200, legacyApp)

  return testCommand(DeployCommand, args, {
    config: {root: cwd},
    mocks: {
      cliConfig: {
        app: defineApplication({
          entry: './src/App.tsx',
          organizationId,
          slug: 'drop-desk-host',
          title: 'Workbench App',
        }),
        deployment: {appId: 'app_existing'},
      },
      isInteractive: true,
    },
  })
}

describe('#deploy app', () => {
  beforeEach(async () => {
    // Set up default mocks
    mockGetLocalPackageVersion.mockImplementation(async (moduleName) => {
      if (moduleName === 'sanity') return '3.0.0'
      if (moduleName === '@sanity/sdk-react') return '1.0.0'
      return null
    })
    mockCheckDir.mockResolvedValue()
    mockReadBuiltManifest.mockResolvedValue({id: 'prebuilt'})
    // No existing app at the app's slug, so a first deploy creates one.
    mockListApplications.mockResolvedValue([])
    // Default to empty manifest for app deployments
    mockExtractCoreAppManifest.mockResolvedValue(undefined)
    // Optional: plain apps and deploys that fail early make neither request.
    mockApi({apiVersion: 'v2026-11-27', uri: `/organizations/${organizationId}`})
      .optionally()
      .reply(200, {name: 'Acme'})
      .persist()
    mockApi({uri: '/users/me'}).optionally().reply(200, {name: 'Sam'}).persist()
  })

  afterEach(() => {
    process.exitCode = previousExitCode
    vi.clearAllMocks()
    const pending = pendingMocks()
    cleanAll()
    expect(pending, 'pending mocks').toEqual([])
  })

  test('shows an error for invalid flags', async () => {
    const {error} = await testCommand(DeployCommand, ['--invalid'])

    expect(error?.message).toContain('Nonexistent flag: --invalid')
    expect(error?.oclif?.exit).toBe(2)
  })

  test.each([
    {existingCount: 0, useConfigTitle: false},
    {existingCount: 1, useConfigTitle: true},
    {existingCount: 3, useConfigTitle: false},
  ])(
    '--create deploys a new app without prompts with $existingCount existing apps',
    async ({existingCount, useConfigTitle}) => {
      const cwd = await testFixture('basic-app')
      process.cwd = () => cwd
      const application = {
        appHost: 'new-app-host',
        createdAt: '2026-01-01T00:00:00Z',
        id: 'new-app-id',
        organizationId,
        projectId: null,
        title: 'New App',
        type: 'coreApp' as const,
        updatedAt: '2026-01-01T00:00:00Z',
        urlType: 'internal' as const,
      }

      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {legacy: 'only', limit: 'none', organizationId, type: 'coreApp'},
        uri: '/applications',
      })
        .optionally()
        .reply(
          200,
          toApplicationsApiList(
            Array.from({length: existingCount}, (_, index) => ({
              ...application,
              appHost: `existing-${index}`,
              id: `existing-${index}`,
            })),
          ),
        )
      const create = mockApi({
        apiVersion: USER_APPLICATIONS_API_VERSION,
        method: 'post',
        query: {appType: 'coreApp', organizationId},
        uri: '/user-applications',
      }).reply(200, (_uri, body) => {
        expect(body).toEqual({
          appHost: expect.stringMatching(/^[a-z][a-z0-9]{11}$/),
          title: 'New App',
          type: 'coreApp',
          urlType: 'internal',
        })
        return application
      })
      const deploy = mockApi({
        apiVersion: USER_APPLICATIONS_API_VERSION,
        method: 'post',
        query: {appType: 'coreApp'},
        uri: '/user-applications/new-app-id/deployments',
      }).reply(201, {id: 'deployment-id'}, {location: 'https://new-app-host.sanity.app/'})

      const args = ['--create', '--json']
      if (!useConfigTitle) args.push('--title', '  New App  ')
      const {error, stderr, stdout} = await testCommand(DeployCommand, args, {
        config: {root: cwd},
        mocks: {
          cliConfig: {app: {organizationId, ...(useConfigTitle ? {title: '  New App  '} : {})}},
          isInteractive: false,
        },
      })

      if (error) throw error
      expect(JSON.parse(stdout)).toMatchObject({
        action: 'create',
        application: {id: 'new-app-id', title: 'New App'},
        deployed: true,
        url: `https://www.sanity.io/@${organizationId}/application/new-app-id`,
      })
      expect(create.isDone()).toBe(true)
      expect(deploy.isDone()).toBe(true)
      expect(stderr).toContain('Save `deployment.appId` and omit --create')
      expect(mockSelect).not.toHaveBeenCalled()
      expect(mockInput).not.toHaveBeenCalled()
      expect(mockConfirm).not.toHaveBeenCalled()

      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {include: 'config.studio'},
        uri: `/applications/new-app-id`,
      }).reply(200, toApplicationsApiApplication(application))
      mockApi({
        apiVersion: USER_APPLICATIONS_API_VERSION,
        method: 'post',
        query: {appType: 'coreApp'},
        uri: '/user-applications/new-app-id/deployments',
      }).reply(201, {id: 'second-deployment'}, {location: 'https://new-app-host.sanity.app/'})

      const redeploy = await testCommand(DeployCommand, ['--yes', '--json'], {
        config: {root: cwd},
        mocks: {
          cliConfig: {app: {organizationId}, deployment: {appId: 'new-app-id'}},
          isInteractive: false,
        },
      })
      if (redeploy.error) throw redeploy.error
      expect(JSON.parse(redeploy.stdout)).toMatchObject({
        action: 'update',
        application: {id: 'new-app-id'},
        deployed: true,
      })
    },
  )

  test('previews --create in JSON without creating an app or uploading a deployment', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd
    // No HTTP mocks: any attempt to create or upload fails the dry run.
    const {error, stdout} = await testCommand(
      DeployCommand,
      ['--create', '--title', 'New App', '--dry-run', '--json'],
      {
        config: {root: cwd},
        mocks: {cliConfig: {app: {organizationId}}, isInteractive: false},
      },
    )

    if (error) throw error
    expect(JSON.parse(stdout)).toMatchObject({
      action: 'create',
      application: null,
      canDeploy: true,
      errors: {},
      payload: {appId: null},
    })
    expect(mockSelect).not.toHaveBeenCalled()
    expect(mockInput).not.toHaveBeenCalled()
  })

  test.each([
    {dryRun: false, title: undefined},
    {dryRun: false, title: ''},
    {dryRun: false, title: '   '},
    {dryRun: true, title: undefined},
    {dryRun: true, title: ''},
    {dryRun: true, title: '   '},
  ])(
    'rejects --create without a nonblank title (dryRun=$dryRun, title="$title")',
    async ({dryRun, title}) => {
      const cwd = await testFixture('basic-app')
      process.cwd = () => cwd
      const args = ['--create', '--yes', '--json']
      if (dryRun) args.push('--dry-run')
      if (title !== undefined) args.push('--title', title)

      const {stdout} = await testCommand(DeployCommand, args, {
        config: {root: cwd},
        mocks: {cliConfig: {app: {organizationId, title: '   '}}, isInteractive: false},
      })

      expect(process.exitCode).toBe(2)
      const result = JSON.parse(stdout)
      if (dryRun) {
        expect(result.canDeploy).toBe(false)
        expect(Object.values(result.errors).join(' ')).toContain('Pass `--title')
      } else {
        expect(result.deployed).toBe(false)
        expect(result.error.message).toContain('Pass `--title')
      }
      expect(mockInput).not.toHaveBeenCalled()
      expect(mockSelect).not.toHaveBeenCalled()
    },
  )

  test('a title alone does not choose creation over the organization’s existing apps', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {legacy: 'only', limit: 'none', organizationId, type: 'coreApp'},
      uri: '/applications',
    }).reply(
      200,
      toApplicationsApiList([
        {
          appHost: 'existing-host',
          createdAt: '2024-01-01T00:00:00Z',
          id: 'existing-app',
          title: 'Existing App',
          type: 'coreApp',
          updatedAt: '2024-01-01T00:00:00Z',
          urlType: 'internal',
        },
      ]),
    )

    const {stdout} = await testCommand(DeployCommand, ['--title', 'New App', '--json'], {
      config: {root: cwd},
      mocks: {cliConfig: {app: {organizationId}}, isInteractive: false},
    })

    expect(process.exitCode).toBe(2)
    expect(JSON.parse(stdout)).toMatchObject({
      deployed: false,
      error: {message: expect.stringContaining('sanity deploy --create --title')},
    })
    expect(mockSelect).not.toHaveBeenCalled()
  })

  test("should prompt to confirm deleting source directory if it's not empty", async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    mockConfirm.mockResolvedValue(true)
    mockDirIsEmptyOrNonExistent.mockResolvedValue(false)

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: `/applications/${appId}`,
    }).reply(
      200,
      toApplicationsApiApplication({
        appHost: 'existing-host',
        createdAt: '2024-01-01T00:00:00Z',
        id: appId,
        organizationId: 'org-id',
        projectId: null,
        title: 'Existing App',
        type: 'coreApp',
        updatedAt: '2024-01-01T00:00:00Z',
        urlType: 'internal',
      }),
    )

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'coreApp',
      },
      uri: `/user-applications/${appId}/deployments`,
    }).reply(201, {id: 'deployment-id'}, {location: 'https://existing-host.sanity.app/'})

    const {error} = await testCommand(DeployCommand, ['build'], {
      config: {root: cwd},
      mocks: defaultMocks,
    })

    if (error) throw error
    expect(mockConfirm).toHaveBeenCalledWith({
      default: false,
      message: '"./build" is not empty, do you want to proceed?',
    })
  })

  test("should cancel the deployment if the user doesn't want to proceed", async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    mockConfirm.mockResolvedValue(false)

    const {error} = await testCommand(DeployCommand, ['build'], {
      config: {root: cwd},
      mocks: defaultMocks,
    })

    expect(error?.message).toContain('Cancelled.')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('a dry run does not prompt to overwrite a non-empty output directory', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    mockDirIsEmptyOrNonExistent.mockResolvedValue(false)

    // A dry run is a preview; it must not block on the interactive overwrite prompt.
    await testCommand(DeployCommand, ['build', '--dry-run', '--no-build'], {
      config: {root: cwd},
      mocks: defaultMocks,
    })

    expect(mockConfirm).not.toHaveBeenCalled()
  })

  test('should re-deploy app if it already exists', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: `/applications/${appId}`,
    }).reply(
      200,
      toApplicationsApiApplication({
        appHost: 'existing-host',
        createdAt: '2024-01-01T00:00:00Z',
        id: appId,
        organizationId: 'org-id',
        projectId: null,
        title: 'Existing App',
        type: 'coreApp',
        updatedAt: '2024-01-01T00:00:00Z',
        urlType: 'internal',
      }),
    )

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'coreApp',
      },
      uri: `/user-applications/${appId}/deployments`,
    }).reply(201, {id: 'deployment-id'}, {location: 'https://existing-host.sanity.app/'})

    const {error, stderr, stdout} = await testCommand(DeployCommand, [], {
      config: {root: cwd},
      mocks: defaultMocks,
    })
    if (error) throw error

    expect(stderr).toContain('Checking application info')
    expect(stderr).toContain('Verifying local content')
    expect(stderr).toContain('Deploying...')

    expect(stdout).toContain('Success! Application deployed to')
    expect(stdout).toContain('/@org-id/application/app-id')
    expect(stdout).toContain('— "Existing App"')
  })

  test('a plain core app collects no workbench data into the --json payload', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: `/applications/${appId}`,
    }).reply(
      200,
      toApplicationsApiApplication({
        appHost: 'existing-host',
        createdAt: '2024-01-01T00:00:00Z',
        id: appId,
        organizationId: 'org-id',
        projectId: null,
        title: 'Existing App',
        type: 'coreApp',
        updatedAt: '2024-01-01T00:00:00Z',
        urlType: 'internal',
      }),
    )

    const {error, stdout} = await testCommand(DeployCommand, ['--dry-run', '--json'], {
      config: {root: cwd},
      mocks: defaultMocks,
    })

    if (error) throw error
    const {payload} = JSON.parse(stdout)
    expect(Object.keys(payload).toSorted()).toEqual([
      'appId',
      'isAutoUpdating',
      'organizationId',
      'type',
      'version',
    ])
  })

  test('--json lists the upgrade notice for an app without defineApplication and prints the human notice on stderr', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: `/applications/${appId}`,
    }).reply(
      200,
      toApplicationsApiApplication({
        appHost: 'existing-host',
        createdAt: '2024-01-01T00:00:00Z',
        id: appId,
        organizationId,
        title: 'Existing App',
        type: 'coreApp',
        updatedAt: '2024-01-01T00:00:00Z',
        urlType: 'internal',
      }),
    )
    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {appType: 'coreApp'},
      uri: `/user-applications/${appId}/deployments`,
    }).reply(201, {id: 'deployment-id'}, {location: 'https://existing-host.sanity.app/'})
    mockApi({
      apiVersion: 'v2026-11-07',
      uri: `/organizations/${organizationId}/preferences/dashboard.dashboard-2-org-opt-in`,
    }).reply(200, {activeValue: true})

    const {error, stderr, stdout} = await testCommand(DeployCommand, ['--json'], {
      config: {root: cwd},
      mocks: defaultMocks,
    })

    if (error) throw error
    expect(JSON.parse(stdout).notices).toStrictEqual([
      {
        code: 'dashboard-app-upgrade-available',
        docs: 'https://www.sanity.io/docs/dashboard-beta/migrate-an-app-sdk-app',
        fix: 'Move your config to defineApplication and run sanity deploy',
        message:
          'Upgrade available for Existing App. Upgrade this app for better integration with the new dashboard experience and smoother navigation between apps. Upgraded apps can be added as shortcuts on your homepage. The app keeps its ID and slug.',
      },
    ])
    expect(stderr).toContain('↑ Upgrade available for Existing App')
  })

  test('should report the target and files in a dry run without deploying', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    await mkdir(join(cwd, 'dist'), {recursive: true})
    await writeFile(join(cwd, 'dist', 'index.html'), '<html></html>')

    // Read-only target lookup; no deployment POST is mocked, so a real ship
    // would fail nock — proving the dry run never mutates.
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: `/applications/${appId}`,
    }).reply(
      200,
      toApplicationsApiApplication({
        appHost: 'existing-host',
        createdAt: '2024-01-01T00:00:00Z',
        id: appId,
        organizationId: 'org-id',
        projectId: null,
        title: 'Existing App',
        type: 'coreApp',
        updatedAt: '2024-01-01T00:00:00Z',
        urlType: 'internal',
      }),
    )

    const {error, stdout} = await testCommand(DeployCommand, ['--dry-run'], {
      config: {root: cwd},
      mocks: defaultMocks,
    })

    if (error) throw error
    expect(stdout).toContain('Dry run — no changes made.')
    expect(stdout).toContain('Deploys to existing application "Existing App"')
    expect(stdout).toContain('This application can be deployed.')
    expect(stdout).toContain('Files to deploy (')
    expect(stdout).toContain('dist/index.html (')
    expect(stdout).not.toContain('Success! Application deployed')
  })

  test('should exit non-zero for a dry run that cannot deploy', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    // No organizationId configured → the target check fails, so the plan isn't
    // deployable and the dry run must exit non-zero (usable as a CI gate).
    const {error} = await testCommand(DeployCommand, ['--dry-run', '--no-build'], {
      config: {root: cwd},
      mocks: {cliConfig: {app: {}}},
    })

    expect(error).toBeInstanceOf(Error)
    expect(error?.oclif?.exit).toBe(1)
    expect(error?.message).toContain('Deploy blocked')
  })

  test('should reject a defineApplication app that declares no interfaces', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    const app = defineApplication({
      organizationId,
      slug: 'workbench-app',
      title: 'Workbench App',
    })

    const {error} = await testCommand(DeployCommand, [], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          app,
          deployment: {appId},
        },
      },
    })

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('declares no entry, views or web workers')
    expect(error?.oclif?.exit).toBe(2)
    // fails before any directory check or API call
    expect(mockReadBuiltManifest).not.toHaveBeenCalled()
    expect(mockCheckDir).not.toHaveBeenCalled()
  })

  test('creates the app at the configured slug, then deploys, and reports it in --json', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    mockCreateCoreApp.mockResolvedValue({
      application: {
        id: 'app_new',
        organizationId,
        slug: 'drop-desk-host',
        title: 'Workbench App',
        type: 'coreApp',
      },
    })

    const app = defineApplication({
      entry: './src/App.tsx',
      // @ts-expect-error Internal singleton flag.
      isSingleton: true,
      organizationId,
      slug: 'drop-desk-host',
      title: 'Workbench App',
    })

    const {error, stdout} = await testCommand(DeployCommand, ['--json'], {
      config: {root: cwd},
      mocks: {cliConfig: {app}},
    })

    if (error) throw error
    // The app is created before the build so the bundle carries its real id,
    // then that id ships the deployment.
    expect(mockCreateCoreApp).toHaveBeenCalledWith(
      expect.objectContaining({isSingleton: true, slug: 'drop-desk-host'}),
    )
    expect(mockDeployWorkbenchApp).toHaveBeenCalledWith(
      expect.objectContaining({applicationId: 'app_new'}),
    )
    const result = JSON.parse(stdout)
    expect(result.deployed).toBe(true)
    expect(result.action).toBe('create')
    expect(result.url).toBe(`https://${organizationId}.sanity.run/applications/drop-desk-host`)
    expect(result.payload).toMatchObject({appId: null, slug: 'drop-desk-host', type: 'coreApp'})
    expect(result.application).toMatchObject({id: 'app_new', slug: 'drop-desk-host'})
  })

  test('rolls back a freshly created app when the build fails, so its slug is free to retry', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    const rollback = vi.fn()
    mockCreateCoreApp.mockResolvedValue({
      application: {
        id: 'app_new',
        organizationId,
        slug: 'drop-desk-host',
        title: 'Workbench App',
        type: 'coreApp',
      },
      rollback,
    })
    mockBuildApp.mockRejectedValueOnce(new Error('build blew up'))

    const app = defineApplication({
      entry: './src/App.tsx',
      organizationId,
      slug: 'drop-desk-host',
      title: 'Workbench App',
    })

    const {error} = await testCommand(DeployCommand, [], {
      config: {root: cwd},
      mocks: {cliConfig: {app}},
    })

    expect(error).toBeDefined()
    expect(rollback).toHaveBeenCalledTimes(1)
    expect(mockDeployWorkbenchApp).not.toHaveBeenCalled()
  })

  test('rejects --no-build on a first deploy, whose minted id could not be inlined', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    const app = defineApplication({
      entry: './src/App.tsx',
      organizationId,
      slug: 'drop-desk-host',
      title: 'Workbench App',
    })

    const {error} = await testCommand(DeployCommand, ['--no-build'], {
      config: {root: cwd},
      mocks: {cliConfig: {app}},
    })

    expect(error).toBeDefined()
    // Nothing was created — the guard fires before the app record is minted.
    expect(mockCreateCoreApp).not.toHaveBeenCalled()
    expect(mockDeployWorkbenchApp).not.toHaveBeenCalled()
  })

  test('rejects --external, since only studios can be hosted externally', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    const app = defineApplication({
      entry: './src/App.tsx',
      organizationId,
      slug: 'drop-desk-host',
      title: 'Workbench App',
    })

    const {error} = await testCommand(
      DeployCommand,
      ['--external', '--url', 'https://apps.example.com'],
      {config: {root: cwd}, mocks: {cliConfig: {app}}},
    )

    expect(error?.message).toContain('Deploying an app to an external host is not supported')
    expect(mockCreateCoreApp).not.toHaveBeenCalled()
    expect(mockDeployWorkbenchApp).not.toHaveBeenCalled()
  })

  test('a dry run surfaces the configured slug and creates nothing', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    const app = defineApplication({
      entry: './src/App.tsx',
      organizationId,
      slug: 'drop-desk-host',
      title: 'Workbench App',
    })

    const {error, stdout} = await testCommand(DeployCommand, ['--dry-run', '--json'], {
      config: {root: cwd},
      mocks: {cliConfig: {app}},
    })

    if (error) throw error
    const plan = JSON.parse(stdout)
    expect(plan.canDeploy).toBe(true)
    expect(plan.action).toBe('create')
    expect(plan.payload).toMatchObject({
      appId: null,
      slug: 'drop-desk-host',
      title: 'Workbench App',
      type: 'coreApp',
    })
    expect(plan.application).toBeNull()
    expect(mockCreateCoreApp).not.toHaveBeenCalled()
    expect(mockDeployWorkbenchApp).not.toHaveBeenCalled()
  })

  test('declining to replace an app deployed without defineApplication cancels the deploy before the build', async () => {
    mockConfirm.mockResolvedValue(false)

    const {error, stderr} = await replaceLegacyApp([])

    expect(stderr).toContain('Warning: "Workbench App" was deployed for the previous Dashboard')
    expect(error?.message).toContain('Deploy cancelled. "Workbench App" is unchanged.')
    expect(error?.oclif?.exit).toBe(3)
    expect(mockBuildApp).not.toHaveBeenCalled()
    expect(mockDeployWorkbenchApp).not.toHaveBeenCalled()
  })

  test('--json lists the defineApplication replacement warning and deploys without prompting', async () => {
    const {error, stdout} = await replaceLegacyApp(['--json'])

    if (error) throw error
    expect(mockConfirm).not.toHaveBeenCalled()
    expect(JSON.parse(stdout).warnings).toEqual([
      expect.stringContaining(
        `Members of organization ${organizationId} who use the previous Dashboard can no longer open it`,
      ),
    ])
    expect(mockDeployWorkbenchApp).toHaveBeenCalled()
  })

  test('--dry-run with an unknown deployment.appId reports the missing app', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd
    const actual = await vi.importActual<typeof import('@sanity/workbench-cli/deploy')>(
      '@sanity/workbench-cli/deploy',
    )
    vi.mocked(confirmDashboard2Replacement).mockImplementationOnce(
      actual.confirmDashboard2Replacement,
    )
    mockApi({apiVersion: 'vX', uri: '/applications/app_missing'})
      .times(2)
      .reply(404, {error: 'Not found'})

    const {error, stdout} = await testCommand(DeployCommand, ['--dry-run'], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          app: defineApplication({
            entry: './src/App.tsx',
            organizationId,
            slug: 'drop-desk-host',
            title: 'Workbench App',
          }),
          deployment: {appId: 'app_missing'},
        },
      },
    })

    expect(stdout).toContain('cannot be found in your organization')
    expect(error?.message).toContain('Deploy blocked by failing checks.')
  })

  test('a redeploy of an externally hosted app moves it to Sanity hosting at app.slug once confirmed', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd
    mockApi({apiVersion: 'vX', uri: '/applications/app_existing'}).reply(200, {
      externalUrl: 'https://drop-desk.example.com',
      id: 'app_existing',
      organizationId,
      slug: 'drop-desk-old',
      title: 'Workbench App',
      type: 'coreApp',
    })
    mockConfirm.mockResolvedValueOnce(true)

    const {error} = await testCommand(DeployCommand, [], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          app: defineApplication({
            entry: './src/App.tsx',
            organizationId,
            slug: 'drop-desk-host',
            title: 'Workbench App',
          }),
          deployment: {appId: 'app_existing'},
        },
        isInteractive: true,
      },
    })

    if (error) throw error
    expect(mockConfirm).toHaveBeenCalledWith({
      default: false,
      message: 'Move "Workbench App" to Sanity hosting?',
    })
    expect(mockDeployWorkbenchApp).toHaveBeenCalledWith(
      expect.objectContaining({
        applicationId: 'app_existing',
        moveToSanityHosting: true,
        slug: 'drop-desk-host',
      }),
    )
  })

  test('--yes moves an externally hosted app to Sanity hosting without prompting', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd
    mockApi({apiVersion: 'vX', uri: '/applications/app_existing'}).reply(200, {
      externalUrl: 'https://drop-desk.example.com',
      id: 'app_existing',
      organizationId,
      slug: 'drop-desk-old',
      title: 'Workbench App',
      type: 'coreApp',
    })

    const {error} = await testCommand(DeployCommand, ['--yes'], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          app: defineApplication({
            entry: './src/App.tsx',
            organizationId,
            slug: 'drop-desk-host',
            title: 'Workbench App',
          }),
          deployment: {appId: 'app_existing'},
        },
        isInteractive: true,
      },
    })

    if (error) throw error
    expect(mockConfirm).not.toHaveBeenCalled()
    expect(mockDeployWorkbenchApp).toHaveBeenCalledWith(
      expect.objectContaining({applicationId: 'app_existing', moveToSanityHosting: true}),
    )
  })

  test('declining the move to Sanity hosting cancels the deploy before anything is built', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd
    mockApi({apiVersion: 'vX', uri: '/applications/app_existing'}).reply(200, {
      externalUrl: 'https://drop-desk.example.com',
      id: 'app_existing',
      organizationId,
      slug: 'drop-desk-old',
      title: 'Workbench App',
      type: 'coreApp',
    })
    mockConfirm.mockResolvedValueOnce(false)

    const {error} = await testCommand(DeployCommand, [], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          app: defineApplication({
            entry: './src/App.tsx',
            organizationId,
            slug: 'drop-desk-host',
            title: 'Workbench App',
          }),
          deployment: {appId: 'app_existing'},
        },
        isInteractive: true,
      },
    })

    expect(error?.message).toContain('Deploy cancelled. "Workbench App" is unchanged.')
    expect(error?.oclif?.exit).toBe(exitCodes.USER_ABORT)
    expect(mockBuildApp).not.toHaveBeenCalled()
    expect(mockDeployWorkbenchApp).not.toHaveBeenCalled()
  })

  test('a redeploy skips creation and deploys to the configured appId', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    // The configured appId is validated against the applications API before build.
    mockApi({apiVersion: 'vX', uri: '/applications/app_existing'}).reply(200, {
      id: 'app_existing',
      organizationId,
      slug: 'drop-desk-old',
      title: 'Workbench App',
      type: 'coreApp',
    })

    const app = defineApplication({
      entry: './src/App.tsx',
      organizationId,
      slug: 'drop-desk-host',
      title: 'Workbench App',
    })

    const {error, stdout} = await testCommand(DeployCommand, [], {
      config: {root: cwd},
      mocks: {cliConfig: {app, deployment: {appId: 'app_existing'}}},
    })

    if (error) throw error
    expect(mockCreateCoreApp).not.toHaveBeenCalled()
    expect(confirmDashboard2Replacement).toHaveBeenCalledWith({
      applicationId: 'app_existing',
      output: expect.anything(),
      warn: expect.any(Function),
      yes: true,
    })
    expect(mockDeployWorkbenchApp).toHaveBeenCalledWith(
      expect.objectContaining({applicationId: 'app_existing'}),
    )
    expect(stdout).toContain('Workbench App deployed in')
    expect(stdout).toContain('Updated Workbench App.')
    expect(stdout).not.toContain('deployment.appId')
    expect(stdout).toMatch(
      new RegExp(`URL\\s+https://${organizationId}\\.sanity\\.run/applications/drop-desk-host\n`),
    )
  })

  test('an untitled app deploys with its slug in start case as the title', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    mockApi({apiVersion: 'vX', uri: '/applications/app_existing'}).reply(200, {
      id: 'app_existing',
      organizationId,
      slug: 'drop-desk-host',
      title: 'Workbench App',
      type: 'coreApp',
    })

    const app = defineApplication({entry: './src/App.tsx', organizationId, slug: 'drop-desk-host'})

    const {error, stdout} = await testCommand(DeployCommand, [], {
      config: {root: cwd},
      mocks: {cliConfig: {app, deployment: {appId: 'app_existing'}}},
    })

    if (error) throw error
    expect(mockDeployWorkbenchApp).toHaveBeenCalledWith(
      expect.objectContaining({title: 'Drop Desk Host'}),
    )
    expect(stdout).toContain('Updated Drop Desk Host.')
  })

  test('--title wins over the app title from config', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    mockApi({apiVersion: 'vX', uri: '/applications/app_existing'}).reply(200, {
      id: 'app_existing',
      organizationId,
      slug: 'drop-desk-host',
      title: 'Workbench App',
      type: 'coreApp',
    })

    const app = defineApplication({
      entry: './src/App.tsx',
      organizationId,
      slug: 'drop-desk-host',
      title: 'Workbench App',
    })

    const {error} = await testCommand(DeployCommand, ['--title', 'Flag Title'], {
      config: {root: cwd},
      mocks: {cliConfig: {app, deployment: {appId: 'app_existing'}}},
    })

    if (error) throw error
    expect(mockDeployWorkbenchApp).toHaveBeenCalledWith(
      expect.objectContaining({title: 'Flag Title'}),
    )
  })

  describe('without a configured appId', () => {
    const app = defineApplication({
      entry: './src/App.tsx',
      organizationId,
      slug: 'drop-desk-host',
      title: 'Workbench App',
    })
    const takenApp = {
      id: 'app_taken',
      organizationId,
      slug: 'drop-desk-host',
      title: 'Taken App',
      type: 'coreApp',
    }
    const studio = {
      id: 'studio_1',
      organizationId,
      slug: 'a-studio',
      title: 'A Studio',
      type: 'studio',
    }

    let cwd: string

    // The selector lists inside the workbench package, out of `mockListApplications`' reach
    function mockSelectorList(apps: object[]) {
      mockApi({
        apiVersion: 'vX',
        query: {limit: 'none', organizationId},
        uri: '/applications',
      }).reply(200, {data: apps})
    }

    beforeEach(async () => {
      cwd = await testFixture('basic-app')
      process.cwd = () => cwd
      mockListApplications.mockResolvedValue([takenApp, studio])
    })

    test('an interactive deploy offers the existing apps and redeploys the pick', async () => {
      mockSelectorList([takenApp, studio])
      mockApi({apiVersion: 'vX', uri: '/applications/app_taken'}).reply(200, takenApp)
      mockSelect.mockResolvedValue('app_taken')

      const {error, stdout} = await testCommand(DeployCommand, [], {
        config: {root: cwd},
        mocks: {cliConfig: {app}, isInteractive: true},
      })

      if (error) throw error
      expect(mockSelect).toHaveBeenCalledTimes(1)
      expect(mockCreateCoreApp).not.toHaveBeenCalled()
      expect(mockBuildApp).toHaveBeenCalledWith(
        expect.objectContaining({applicationId: 'app_taken'}),
      )
      expect(mockDeployWorkbenchApp).toHaveBeenCalledWith(
        expect.objectContaining({applicationId: 'app_taken'}),
      )
      expect(stdout).toContain('Updated Workbench App.')
      expect(stdout).toContain('deployment.appId: "app_taken"')
    })

    test('picking a new deployment creates the app at the configured slug', async () => {
      const apps = [{...takenApp, slug: 'other-slug'}]
      mockListApplications.mockResolvedValue(apps)
      mockSelectorList(apps)
      mockSelect.mockResolvedValue('NEW_APP')
      mockCreateCoreApp.mockResolvedValue({
        application: {...takenApp, id: 'app_new'},
      })

      const {error, stdout} = await testCommand(DeployCommand, [], {
        config: {root: cwd},
        mocks: {cliConfig: {app}, isInteractive: true},
      })

      if (error) throw error
      expect(mockCreateCoreApp).toHaveBeenCalledWith(
        expect.objectContaining({slug: 'drop-desk-host'}),
      )
      expect(mockDeployWorkbenchApp).toHaveBeenCalledWith(
        expect.objectContaining({applicationId: 'app_new'}),
      )
      expect(stdout).toMatch(/Organization {2}Acme\n/)
      expect(stdout).toMatch(/App {11}Workbench App\n/)
      expect(stdout).toMatch(/Version {7}just now by Sam\n/)
      expect(stdout).toContain('Created Workbench App as a new application.')
      expect(stdout).toContain('deployment.appId: "app_new"')
    })

    test('an interactive deploy without apps of its type creates without prompting', async () => {
      mockListApplications.mockResolvedValue([studio])
      mockSelectorList([studio])
      mockCreateCoreApp.mockResolvedValue({application: {...takenApp, id: 'app_new'}})

      const {error} = await testCommand(DeployCommand, [], {
        config: {root: cwd},
        mocks: {cliConfig: {app}, isInteractive: true},
      })

      if (error) throw error
      expect(mockSelect).not.toHaveBeenCalled()
      expect(mockCreateCoreApp).toHaveBeenCalled()
    })

    test.each([
      {args: [], isInteractive: false, label: 'an unattended deploy'},
      {args: ['--no-build'], isInteractive: true, label: '--no-build'},
    ])('$label skips the prompt and reports the taken slug', async ({args, isInteractive}) => {
      const {error} = await testCommand(DeployCommand, args, {
        config: {root: cwd},
        mocks: {cliConfig: {app}, isInteractive},
      })

      expect(error?.message).toContain(
        'An application already exists at slug "drop-desk-host" in this organization (app ID app_taken)',
      )
      expect(mockSelect).not.toHaveBeenCalled()
      expect(mockCreateCoreApp).not.toHaveBeenCalled()
    })

    test('--json never prompts and reports the existing app id with its fix', async () => {
      const {stdout} = await testCommand(DeployCommand, ['--json'], {
        config: {root: cwd},
        mocks: {cliConfig: {app}, isInteractive: true},
      })

      expect(JSON.parse(stdout)).toMatchObject({
        deployed: false,
        error: {
          message: expect.stringContaining(
            "(app ID app_taken): Add `deployment: {appId: 'app_taken'}` to sanity.cli.ts",
          ),
        },
      })
      expect(mockSelect).not.toHaveBeenCalled()
    })

    test('an interactive --dry-run never prompts and reports the existing app id with its fix', async () => {
      const {error, stdout} = await testCommand(DeployCommand, ['--dry-run'], {
        config: {root: cwd},
        mocks: {cliConfig: {app}, isInteractive: true},
      })

      expect(error?.message).toContain('Deploy blocked')
      expect(stdout).toContain('(app ID app_taken)')
      expect(stdout).toContain("Add `deployment: {appId: 'app_taken'}` to sanity.cli.ts")
      expect(mockSelect).not.toHaveBeenCalled()
    })
  })

  test('a panel-only app links the organization workbench in human and --json output', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    const app = defineApplication({
      organizationId,
      slug: 'drop-desk-host',
      title: 'Workbench App',
      views: [definePanelView({name: 'feed', src: './src/App.tsx', title: 'Feed'})],
    })
    const deploy = (args: string[]) => {
      mockApi({apiVersion: 'vX', uri: '/applications/app_existing'}).reply(200, {
        id: 'app_existing',
        organizationId,
        slug: 'drop-desk-host',
        title: 'Workbench App',
        type: 'coreApp',
      })
      return testCommand(DeployCommand, args, {
        config: {root: cwd},
        mocks: {cliConfig: {app, deployment: {appId: 'app_existing'}}},
      })
    }

    const human = await deploy([])
    if (human.error) throw human.error
    expect(human.stdout).toMatch(new RegExp(`URL\\s+https://${organizationId}\\.sanity\\.run\n`))

    const json = await deploy(['--json'])
    if (json.error) throw json.error
    expect(JSON.parse(json.stdout).url).toBe(`https://${organizationId}.sanity.run`)

    const dryRun = await deploy(['--dry-run', '--json'])
    if (dryRun.error) throw dryRun.error
    expect(JSON.parse(dryRun.stdout).url).toBe(`https://${organizationId}.sanity.run`)
  })

  test.each([
    {
      app: {entry: './src/App.tsx'},
      label: 'an app view',
      url: 'https://acme.sanity.run/applications/drop-desk-host',
    },
    {
      app: {views: [definePanelView({name: 'feed', src: './src/App.tsx', title: 'Feed'})]},
      label: 'only a panel',
      url: 'https://acme.sanity.run',
    },
  ])(
    "an app with $label links the organization's host slug in human, --json and --dry-run output",
    async ({app: entry, url}) => {
      // Replaces the shared lookups, which answer without a host slug.
      cleanAll()
      mockApi({apiVersion: 'v2026-11-27', uri: `/organizations/${organizationId}`})
        .reply(200, {name: 'Acme', slug: 'acme'})
        .persist()
      mockApi({uri: '/users/me'}).optionally().reply(200, {name: 'Sam'}).persist()
      const app = defineApplication({
        ...entry,
        organizationId,
        slug: 'drop-desk-host',
        title: 'Workbench App',
      })

      const human = await redeployExisting(app, [])
      if (human.error) throw human.error
      expect(human.stdout).toMatch(new RegExp(`URL\\s+${url}\n`))

      const json = await redeployExisting(app, ['--json'])
      if (json.error) throw json.error
      expect(JSON.parse(json.stdout).url).toBe(url)

      const dryRun = await redeployExisting(app, ['--dry-run', '--json'])
      if (dryRun.error) throw dryRun.error
      expect(JSON.parse(dryRun.stdout).url).toBe(url)
    },
  )

  test('a failed organization lookup still deploys, linking the org ID host', async () => {
    cleanAll()
    mockApi({apiVersion: 'v2026-11-27', uri: `/organizations/${organizationId}`}).reply(403, {
      message: 'Forbidden',
    })
    mockApi({uri: '/users/me'}).reply(200, {name: 'Sam'})
    const app = defineApplication({
      entry: './src/App.tsx',
      organizationId,
      slug: 'drop-desk-host',
      title: 'Workbench App',
    })

    const {error, stdout} = await redeployExisting(app, [])

    expect(error).toBeUndefined()
    expect(stdout).toMatch(
      new RegExp(`URL\\s+https://${organizationId}\\.sanity\\.run/applications/drop-desk-host\n`),
    )
    expect(stdout).toContain('Organization  org-id')
  })

  test.each([
    {args: [], label: "the build's", source: 'build'},
    {args: ['--no-build'], label: "the output directory's", source: 'directory'},
  ])('a redeploy ships $label federation manifest', async ({args, source}) => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    mockApi({apiVersion: 'vX', uri: '/applications/app_existing'}).reply(200, {
      id: 'app_existing',
      organizationId,
      slug: 'drop-desk-host',
      title: 'Workbench App',
      type: 'coreApp',
    })
    const mfManifest = {id: source}
    if (source === 'build') mockBuildApp.mockResolvedValueOnce({mfManifest})
    else mockReadBuiltManifest.mockResolvedValueOnce(mfManifest)

    const app = defineApplication({
      entry: './src/App.tsx',
      organizationId,
      slug: 'drop-desk-host',
      title: 'Workbench App',
    })

    const {error} = await testCommand(DeployCommand, args, {
      config: {root: cwd},
      mocks: {cliConfig: {app, deployment: {appId: 'app_existing'}}},
    })

    if (error) throw error
    expect(mockDeployWorkbenchApp).toHaveBeenCalledWith(expect.objectContaining({mfManifest}))
  })

  test('ships the workbench app icon image to Brett', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd
    await writeFile(join(cwd, 'icon.png'), 'png bytes')

    mockCreateCoreApp.mockResolvedValue({
      application: {
        id: 'app_new',
        organizationId,
        slug: 'drop-desk-host',
        title: 'Workbench App',
        type: 'coreApp',
      },
    })

    const app = defineApplication({
      entry: './src/App.tsx',
      icon: './icon.png',
      organizationId,
      slug: 'drop-desk-host',
      title: 'Workbench App',
    })

    const {error} = await testCommand(DeployCommand, [], {
      config: {root: cwd},
      mocks: {cliConfig: {app}},
    })

    if (error) throw error
    // The icon syncs with the deployment, whether the app was just created or not.
    expect(mockDeployWorkbenchApp).toHaveBeenCalledWith(
      expect.objectContaining({
        icon: expect.objectContaining({contentType: 'image/png', image: Buffer.from('png bytes')}),
      }),
    )
  })

  test('fails the deploy when the workbench app icon cannot be read (does not silently skip)', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    const app = defineApplication({
      entry: './src/App.tsx',
      icon: './missing-icon.svg',
      organizationId,
      slug: 'drop-desk-host',
      title: 'Workbench App',
    })

    const {error} = await testCommand(DeployCommand, [], {
      config: {root: cwd},
      mocks: {cliConfig: {app}},
    })

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('Can\'t use icon "./missing-icon.svg"')
    // The icon is read before the app is created, so a bad path fails fast.
    expect(mockCreateCoreApp).not.toHaveBeenCalled()
    expect(mockDeployWorkbenchApp).not.toHaveBeenCalled()
  })

  test('should PATCH user-application when manifest title differs from existing app title', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    mockExtractCoreAppManifest.mockResolvedValue({
      title: 'New Title From Manifest',
      version: '1',
    })

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: `/applications/${appId}`,
    }).reply(
      200,
      toApplicationsApiApplication({
        appHost: 'existing-host',
        createdAt: '2024-01-01T00:00:00Z',
        id: appId,
        organizationId: 'org-id',
        projectId: null,
        title: 'Existing App',
        type: 'coreApp',
        updatedAt: '2024-01-01T00:00:00Z',
        urlType: 'internal',
      }),
    )

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'patch',
      query: {appType: 'coreApp'},
      uri: `/user-applications/${appId}`,
    }).reply(200, {
      appHost: 'existing-host',
      createdAt: '2024-01-01T00:00:00Z',
      id: appId,
      organizationId: 'org-id',
      projectId: null,
      title: 'New Title From Manifest',
      type: 'coreApp',
      updatedAt: '2024-01-01T00:00:00Z',
      urlType: 'internal',
    })

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {appType: 'coreApp'},
      uri: `/user-applications/${appId}/deployments`,
    }).reply(201, {id: 'deployment-id'}, {location: 'https://existing-host.sanity.app/'})

    const {error, stderr, stdout} = await testCommand(DeployCommand, [], {
      config: {root: cwd},
      mocks: {
        ...defaultMocks,
        token: 'test-token',
      },
    })

    if (error) throw error
    expect(stdout).toContain('Updating title from "Existing App" to "New Title From Manifest"')
    expect(stderr).toContain('Updating application')
    expect(stdout).toContain('Success! Application deployed')
  })

  test('does not PATCH when manifest title matches existing app title', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    const sameTitle = 'Test App'
    mockExtractCoreAppManifest.mockResolvedValue({
      title: sameTitle,
      version: '1',
    })

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: `/applications/${appId}`,
    }).reply(
      200,
      toApplicationsApiApplication({
        appHost: 'existing-host',
        createdAt: '2024-01-01T00:00:00Z',
        id: appId,
        organizationId: 'org-id',
        projectId: null,
        title: sameTitle,
        type: 'coreApp',
        updatedAt: '2024-01-01T00:00:00Z',
        urlType: 'internal',
      }),
    )

    // No PATCH mock - deploy should go straight to POST deployments
    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {appType: 'coreApp'},
      uri: `/user-applications/${appId}/deployments`,
    }).reply(201, {id: 'deployment-id'}, {location: 'https://existing-host.sanity.app/'})

    const {error, stderr, stdout} = await testCommand(DeployCommand, [], {
      config: {root: cwd},
      mocks: {
        ...defaultMocks,
        token: 'test-token',
      },
    })

    if (error) throw error
    expect(stderr).not.toContain('Updating application')
    expect(stdout).toContain('Success! Application deployed')
  })

  test('should handle missing @sanity/sdk-react version', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    mockGetLocalPackageVersion.mockResolvedValue(null)

    const {error} = await testCommand(DeployCommand, [], {
      config: {root: cwd},
      mocks: defaultMocks,
    })

    expect(error?.message).toContain('Failed to find installed @sanity/sdk-react version')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('should create new user application if none exists', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    const newAppId = 'new-app-id'
    const deploymentId = 'deployment-id'

    mockInput.mockResolvedValue('Test App')

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {legacy: 'only', limit: 'none', organizationId, type: 'coreApp'},
      uri: '/applications',
    }).reply(200, toApplicationsApiList([]))

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'coreApp',
        organizationId,
      },
      uri: `/user-applications`,
    }).reply(200, {
      appHost: 'generated-host',
      createdAt: '2024-01-01T00:00:00Z',
      id: newAppId,
      organizationId,
      projectId: null,
      title: 'Test App',
      type: 'coreApp',
      updatedAt: '2024-01-01T00:00:00Z',
      urlType: 'internal',
    })

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'coreApp',
      },
      uri: `/user-applications/${newAppId}/deployments`,
    }).reply(201, {id: deploymentId}, {location: 'https://generated-host.sanity.app/'})

    const {error, stderr, stdout} = await testCommand(DeployCommand, [], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          app: {
            organizationId,
          },
        },
        isInteractive: true,
      },
    })

    if (error) throw error
    expect(stdout).toContain('Success! Application deployed')
    expect(stdout).toContain(
      `Add the deployment.appId to your sanity.cli.js or sanity.cli.ts file:`,
    )
    expect(stdout).toContain(`deployment: {\n  appId: '${newAppId}',`)
    expect(stdout).not.toContain('omit --create')
    expect(mockInput).toHaveBeenCalledWith({
      message: 'Enter a title for your application:',
      validate: expect.any(Function),
    })

    // Verify the spinner is stopped before returning - a running spinner
    // blocks the subsequent input() prompt, causing the CLI to hang
    expect(stderr).toContain('No application ID configured')
  })

  test('--yes creates using app.title from config without prompting', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    const newAppId = 'new-app-id'

    // No existing apps and no appId, but app.title in config supplies the name.
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {legacy: 'only', limit: 'none', organizationId, type: 'coreApp'},
      uri: '/applications',
    }).reply(200, toApplicationsApiList([]))

    let createBody: {title?: string} | undefined
    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {appType: 'coreApp', organizationId},
      uri: `/user-applications`,
    }).reply(200, (_uri, body) => {
      createBody = body as {title?: string}
      return {
        appHost: 'generated-host',
        createdAt: '2024-01-01T00:00:00Z',
        id: newAppId,
        organizationId,
        projectId: null,
        title: 'Config App',
        type: 'coreApp',
        updatedAt: '2024-01-01T00:00:00Z',
        urlType: 'internal',
      }
    })

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {appType: 'coreApp'},
      uri: `/user-applications/${newAppId}/deployments`,
    }).reply(201, {id: 'deployment-id'}, {location: 'https://generated-host.sanity.app/'})

    const {error} = await testCommand(DeployCommand, ['--yes'], {
      config: {root: cwd},
      mocks: {cliConfig: {app: {organizationId, title: 'Config App'}}},
    })

    if (error) throw error
    expect(mockInput).not.toHaveBeenCalled()
    expect(createBody).toMatchObject({title: 'Config App'})
  })

  test('should skip build when --no-build flag is used', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    const existingAppId = 'existing-app-id'
    const deploymentId = 'deployment-id'

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: `/applications/${existingAppId}`,
    }).reply(
      200,
      toApplicationsApiApplication({
        appHost: 'existing-host',
        createdAt: '2024-01-01T00:00:00Z',
        id: existingAppId,
        organizationId,
        projectId: null,
        title: 'Existing App',
        type: 'coreApp',
        updatedAt: '2024-01-01T00:00:00Z',
        urlType: 'internal',
      }),
    )

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'coreApp',
      },
      uri: `/user-applications/${existingAppId}/deployments`,
    }).reply(201, {id: deploymentId}, {location: 'https://existing-host.sanity.app/'})

    const {error, stdout} = await testCommand(DeployCommand, ['--no-build'], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          ...defaultMocks.cliConfig,
          deployment: {
            appId: existingAppId,
          },
        },
      },
    })

    if (error) throw error
    expect(stdout).toContain('Success! Application deployed')
    expect(mockBuildApp).not.toHaveBeenCalled()
  })

  test('should handle directory check errors', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    const existingAppId = 'existing-app-id'

    mockCheckDir.mockRejectedValue(new Error('Directory check failed'))

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: `/applications/${existingAppId}`,
    }).reply(
      200,
      toApplicationsApiApplication({
        appHost: 'existing-host',
        createdAt: '2024-01-01T00:00:00Z',
        id: existingAppId,
        organizationId,
        projectId: null,
        title: 'Existing App',
        type: 'coreApp',
        updatedAt: '2024-01-01T00:00:00Z',
        urlType: 'internal',
      }),
    )

    const {error} = await testCommand(DeployCommand, ['--no-build'], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          ...defaultMocks.cliConfig,
          deployment: {
            appId: existingAppId,
          },
        },
      },
    })

    // The underlying checkDir failure surfaces verbatim
    expect(error?.message).toContain('Directory check failed')
    expect(error?.oclif?.exit).toBe(1)
  })

  test("should error when fetching user applications if user doesn't have org access", async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    const anotherAppId = 'some-app-id'
    const anotherOrganizationId = 'org-without-access'

    // Simulate API returning 403 Forbidden for the given org
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: `/applications/${anotherAppId}`,
    }).reply(403, {
      error: 'Forbidden',
    })

    const {error} = await testCommand(DeployCommand, ['--no-build'], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          app: {
            organizationId: anotherOrganizationId,
          },
          deployment: {
            appId: anotherAppId,
          },
        },
      },
    })

    expect(error?.message).toContain(
      `You don’t have permission to view applications for the configured organization ID ("${anotherOrganizationId}")`,
    )
    expect(error?.oclif?.exit).toBe(1)
  })

  test('should handle user-applications endpoint errors', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    const existingAppId = 'existing-app-id'

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: `/applications/${existingAppId}`,
    }).reply(500, {
      error: 'Internal server error',
    })

    const {error} = await testCommand(DeployCommand, ['--no-build'], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          ...defaultMocks.cliConfig,
          deployment: {
            appId: existingAppId,
          },
        },
      },
    })

    expect(error?.message).toContain('Failed to resolve deploy target')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('explains when the user-applications endpoint is unavailable', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    const existingAppId = 'existing-app-id'

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: `/applications/${existingAppId}`,
    })
      .times(6)
      .reply(503, '<html><body><h1>503 Service Temporarily Unavailable</h1></body></html>', {
        'Content-Type': 'text/html',
      })

    const {error} = await testCommand(DeployCommand, ['--no-build'], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          ...defaultMocks.cliConfig,
          deployment: {
            appId: existingAppId,
          },
        },
      },
    })

    expect(error?.message).toContain(
      'Failed to resolve deploy target: Sanity’s deployment service is unavailable (HTTP 503)',
    )
    expect(error?.message).toContain('https://www.sanity-status.com')
    expect(error?.message).not.toContain('<html>')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('explains when the user-applications endpoint cannot be reached', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    const existingAppId = 'existing-app-id'

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: `/applications/${existingAppId}`,
    }).replyWithError({code: 'ECONNREFUSED', message: 'connect ECONNREFUSED'})

    const {error} = await testCommand(DeployCommand, ['--no-build'], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          ...defaultMocks.cliConfig,
          deployment: {
            appId: existingAppId,
          },
        },
      },
    })

    expect(error?.message).toContain(
      'Failed to resolve deploy target: Couldn’t reach the Sanity API (ECONNREFUSED)',
    )
    expect(error?.message).toContain('Check your internet connection and proxy settings')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('explains when the deployments endpoint is unavailable', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    const existingAppId = 'existing-app-id'

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: `/applications/${existingAppId}`,
    }).reply(
      200,
      toApplicationsApiApplication({
        appHost: 'existing-host',
        createdAt: '2024-01-01T00:00:00Z',
        id: existingAppId,
        organizationId,
        projectId: null,
        title: 'Existing App',
        type: 'coreApp',
        updatedAt: '2024-01-01T00:00:00Z',
        urlType: 'internal',
      }),
    )

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'coreApp',
      },
      uri: `/user-applications/${existingAppId}/deployments`,
    }).reply(502, {error: 'Bad Gateway'})

    const {error} = await testCommand(DeployCommand, ['--no-build'], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          ...defaultMocks.cliConfig,
          deployment: {
            appId: existingAppId,
          },
        },
      },
    })

    expect(error?.message).toContain(
      'Error deploying application: Sanity’s deployment service is unavailable (HTTP 502)',
    )
    expect(error?.oclif?.exit).toBe(1)
  })

  test('should handle deployment API errors', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    const existingAppId = 'existing-app-id'

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: `/applications/${existingAppId}`,
    }).reply(
      200,
      toApplicationsApiApplication({
        appHost: 'existing-host',
        createdAt: '2024-01-01T00:00:00Z',
        id: existingAppId,
        organizationId,
        projectId: null,
        title: 'Existing App',
        type: 'coreApp',
        updatedAt: '2024-01-01T00:00:00Z',
        urlType: 'internal',
      }),
    )

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'coreApp',
      },
      uri: `/user-applications/${existingAppId}/deployments`,
    }).reply(500, {
      error: 'Internal server error',
    })

    const {error} = await testCommand(DeployCommand, ['--no-build'], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          ...defaultMocks.cliConfig,
          deployment: {
            appId: existingAppId,
          },
        },
      },
    })

    expect(error?.message).toContain('Error deploying application')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('should show an error if deployment.appId is configured but the application does not exist', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    const nonExistentAppId = 'non-existent-app-id'

    // Simulate API returning no user application for the given app.id
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: `/applications/${nonExistentAppId}`,
    }).reply(404, {
      error: 'Not found',
    })

    const {error} = await testCommand(DeployCommand, ['--no-build'], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          ...defaultMocks.cliConfig,
          deployment: {
            appId: nonExistentAppId,
          },
        },
      },
    })

    expect(error?.message).toContain(
      'The `appId` provided in your configuration’s `deployment` object cannot be found in your organization',
    )
    expect(error?.oclif?.exit).toBe(1)
  })

  test('should show an error if deployment.appId and app.id (deprecated) are both in use', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    const {error} = await testCommand(DeployCommand, ['--no-build'], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          ...defaultMocks.cliConfig,
          app: {
            id: appId,
            organizationId,
          },
        },
      },
    })

    expect(error?.message).toContain(
      'Both `app.id` (deprecated) and `deployment.appId` are set: Remove `app.id` from sanity.cli.ts',
    )
    expect(error?.oclif?.exit).toBe(1)
  })

  test('a dry run also blocks when app.id and deployment.appId are both set', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    // The dry run must surface the same conflict a real deploy fails on, rather
    // than reporting the app as deployable.
    const {error} = await testCommand(DeployCommand, ['--dry-run', '--no-build'], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          ...defaultMocks.cliConfig,
          app: {
            id: appId,
            organizationId,
          },
        },
      },
    })

    expect(error).toBeInstanceOf(Error)
    expect(error?.oclif?.exit).toBe(1)
    expect(error?.message).toContain('Deploy blocked')
  })

  test('should show a warning if app.id (deprecated) is used', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    const {stderr} = await testCommand(DeployCommand, ['--no-build'], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          app: {
            id: appId,
            organizationId,
          },
        },
      },
    })

    // oclif wraps the warning at terminal width and prefixes continuation lines
    // (`›` on Unix, `»` on Windows); flatten before asserting the full copy
    const flatStderr = stderr.replaceAll(/\s*\n\s*[›»]?\s*/g, ' ')
    expect(flatStderr).toContain(
      'The `app.id` config is deprecated: Move it to `deployment.appId` in sanity.cli.ts',
    )
  })

  test('should handle app creation with retry when host is taken', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    const newAppId = 'new-app-id'
    const deploymentId = 'deployment-id'

    mockInput.mockResolvedValue('Test App')

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {legacy: 'only', limit: 'none', organizationId, type: 'coreApp'},
      uri: '/applications',
    }).reply(200, toApplicationsApiList([]))

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'coreApp',
        organizationId,
      },
      uri: `/user-applications`,
    })
      .once()
      .reply(409, {
        message: 'App host already taken',
        statusCode: 409,
      })

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'coreApp',
        organizationId,
      },
      uri: `/user-applications`,
    })
      .once()
      .reply(200, {
        appHost: 'generated-host-2',
        createdAt: '2024-01-01T00:00:00Z',
        id: newAppId,
        organizationId,
        projectId: null,
        title: 'Test App',
        type: 'coreApp',
        updatedAt: '2024-01-01T00:00:00Z',
        urlType: 'internal',
      })

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'coreApp',
      },
      uri: `/user-applications/${newAppId}/deployments`,
    }).reply(201, {id: deploymentId}, {location: 'https://generated-host-2.sanity.app/'})

    const {error, stdout} = await testCommand(DeployCommand, [], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          app: {
            organizationId,
          },
        },
        isInteractive: true,
      },
    })

    if (error) throw error
    expect(stdout).toContain('Success! Application deployed')
  })

  test('should handle app creation failure with non-retryable error', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    mockInput.mockResolvedValue('Test App')

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {legacy: 'only', limit: 'none', organizationId, type: 'coreApp'},
      uri: '/applications',
    }).reply(200, toApplicationsApiList([]))

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'coreApp',
        organizationId,
      },
      uri: `/user-applications`,
    }).reply(500, {
      message: 'Internal server error',
      statusCode: 500,
    })

    const {error} = await testCommand(DeployCommand, [], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          app: {
            organizationId,
          },
        },
        isInteractive: true,
      },
    })

    expect(error?.message).toContain('Error deploying application')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('should allow selecting from list of apps', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    const existingAppId1 = 'existing-app-id-1'
    const existingAppId2 = 'existing-app-id-2'
    const deploymentId = 'deployment-id'

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {legacy: 'only', limit: 'none', organizationId, type: 'coreApp'},
      uri: '/applications',
    }).reply(
      200,
      toApplicationsApiList([
        {
          appHost: 'existing-host-1',
          createdAt: '2024-01-01T00:00:00Z',
          id: existingAppId1,
          organizationId,
          projectId: null,
          title: 'Existing App 1',
          type: 'coreApp',
          updatedAt: '2024-01-01T00:00:00Z',
          urlType: 'internal',
        },
        {
          appHost: 'existing-host-2',
          createdAt: '2024-01-01T00:00:00Z',
          id: existingAppId2,
          organizationId,
          projectId: null,
          title: 'Existing App 2',
          type: 'coreApp',
          updatedAt: '2024-01-01T00:00:00Z',
          urlType: 'internal',
        },
      ]),
    )

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'coreApp',
      },
      uri: `/user-applications/${existingAppId2}/deployments`,
    }).reply(201, {id: deploymentId}, {location: 'https://existing-host-2.sanity.app/'})

    mockSelect.mockResolvedValue('existing-host-2')

    const {error, stdout} = await testCommand(DeployCommand, [], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          app: {
            organizationId,
          },
        },
        isInteractive: true,
      },
    })

    if (error) throw error
    expect(stdout).toContain('Success! Application deployed')
    expect(stdout).toContain(
      `Add the deployment.appId to your sanity.cli.js or sanity.cli.ts file:`,
    )
    expect(stdout).toContain(`deployment: {\n  appId: '${existingAppId2}',`)
  })

  test('should allow creating a new app by selecting from list of apps', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    const existingAppId1 = 'existing-app-id-1'
    const existingAppId2 = 'existing-app-id-2'
    const newAppId = 'new-app-id'
    const deploymentId = 'deployment-id'

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {legacy: 'only', limit: 'none', organizationId, type: 'coreApp'},
      uri: '/applications',
    }).reply(
      200,
      toApplicationsApiList([
        {
          appHost: 'existing-host-1',
          createdAt: '2024-01-01T00:00:00Z',
          id: existingAppId1,
          organizationId,
          projectId: null,
          title: 'Existing App 1',
          type: 'coreApp',
          updatedAt: '2024-01-01T00:00:00Z',
          urlType: 'internal',
        },
        {
          appHost: 'existing-host-2',
          createdAt: '2024-01-01T00:00:00Z',
          id: existingAppId2,
          organizationId,
          projectId: null,
          title: 'Existing App 2',
          type: 'coreApp',
          updatedAt: '2024-01-01T00:00:00Z',
          urlType: 'internal',
        },
      ]),
    )

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'coreApp',
        organizationId,
      },
      uri: `/user-applications`,
    }).reply(200, {
      appHost: 'generated-host',
      createdAt: '2024-01-01T00:00:00Z',
      id: newAppId,
      organizationId,
      projectId: null,
      title: 'Test App',
      type: 'coreApp',
      updatedAt: '2024-01-01T00:00:00Z',
      urlType: 'internal',
    })

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'coreApp',
      },
      uri: `/user-applications/${newAppId}/deployments`,
    }).reply(201, {id: deploymentId}, {location: 'https://generated-host.sanity.app/'})

    mockSelect.mockResolvedValue('NEW_APP')

    const {error, stdout} = await testCommand(DeployCommand, [], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          app: {
            organizationId,
          },
        },
        isInteractive: true,
      },
    })

    if (error) throw error
    expect(stdout).toContain('Success! Application deployed')
    expect(stdout).toContain(
      `Add the deployment.appId to your sanity.cli.js or sanity.cli.ts file:`,
    )
    expect(stdout).toContain(`deployment: {\n  appId: '${newAppId}',`)
  })

  test('should throw an error if organizationId is not set', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    const {error} = await testCommand(DeployCommand, [], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          app: {
            organizationId: undefined,
          },
        },
      },
    })

    expect(error?.message).toContain(
      'sanity.cli.ts does not contain an organization identifier ("app.organizationId"), which is required for the Sanity CLI to communicate with the Sanity API',
    )
    expect(error?.oclif?.exit).toBe(1)
  })

  test('should deploy app with manifest when manifest is provided', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    const manifest = {
      icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"></svg>',
      title: 'Test App',
      version: '1' as const,
    }

    mockExtractCoreAppManifest.mockResolvedValue(manifest)

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: `/applications/${appId}`,
    }).reply(
      200,
      toApplicationsApiApplication({
        appHost: 'existing-host',
        createdAt: '2024-01-01T00:00:00Z',
        id: appId,
        organizationId,
        projectId: null,
        title: 'Existing App',
        type: 'coreApp',
        updatedAt: '2024-01-01T00:00:00Z',
        urlType: 'internal',
      }),
    )

    // Manifest title differs from existing app, so deploy PATCHes to update title
    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'patch',
      query: {appType: 'coreApp'},
      uri: `/user-applications/${appId}`,
    }).reply(200, {
      appHost: 'existing-host',
      createdAt: '2024-01-01T00:00:00Z',
      id: appId,
      organizationId,
      projectId: null,
      title: 'Test App',
      type: 'coreApp',
      updatedAt: '2024-01-01T00:00:00Z',
      urlType: 'internal',
    })

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'coreApp',
      },
      uri: `/user-applications/${appId}/deployments`,
    }).reply(201, {id: 'deployment-id'}, {location: 'https://existing-host.sanity.app/'})

    const {error, stdout} = await testCommand(DeployCommand, [], {
      config: {root: cwd},
      mocks: defaultMocks,
    })

    if (error) throw error
    expect(stdout).toContain('Success! Application deployed')
    expect(mockExtractCoreAppManifest).toHaveBeenCalled()
  })

  test('should test input validation for app title', async () => {
    const cwd = await testFixture('basic-app')
    process.cwd = () => cwd

    const newAppId = 'new-app-id'
    const deploymentId = 'deployment-id'

    mockInput.mockResolvedValue('Valid App Title')

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {legacy: 'only', limit: 'none', organizationId, type: 'coreApp'},
      uri: '/applications',
    }).reply(200, toApplicationsApiList([]))

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'coreApp',
        organizationId,
      },
      uri: `/user-applications`,
    }).reply(200, {
      appHost: 'generated-host',
      createdAt: '2024-01-01T00:00:00Z',
      id: newAppId,
      organizationId,
      projectId: null,
      title: 'Valid App Title',
      type: 'coreApp',
      updatedAt: '2024-01-01T00:00:00Z',
      urlType: 'internal',
    })

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'coreApp',
      },
      uri: `/user-applications/${newAppId}/deployments`,
    }).reply(201, {id: deploymentId}, {location: 'https://generated-host.sanity.app/'})

    const {error} = await testCommand(DeployCommand, [], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          app: {
            organizationId,
          },
        },
        isInteractive: true,
      },
    })

    if (error) throw error

    expect(mockInput).toHaveBeenCalledWith({
      message: 'Enter a title for your application:',
      validate: expect.any(Function),
    })
  })
})
