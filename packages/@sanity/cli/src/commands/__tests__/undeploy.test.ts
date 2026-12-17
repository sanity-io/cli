import {exitCodes} from '@sanity/cli-core/ExitCodes'
import {confirm} from '@sanity/cli-core/ux'
import {mockApi, testCommand} from '@sanity/cli-test'
import {
  defineApplication,
  defineDashboard,
  unstable_defineMediaLibrary,
} from '@sanity/workbench-cli'
import {cleanAll, pendingMocks} from 'nock'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {
  APPLICATIONS_API_VERSION,
  toApplicationsApiApplication,
  toApplicationsApiList,
} from '../../../test/helpers/applicationsApi.js'
import {UndeployCommand} from '../undeploy.js'
import {anInstallation, installationsResponse} from './fixtures/installations.js'

const hasBlueprintConfig = vi.hoisted(() => vi.fn())
vi.mock('../../util/checkoutBlueprint.js', () => ({hasBlueprintConfig}))

vi.mock('@sanity/cli-core/ux', async () => {
  const actual = await vi.importActual<typeof import('@sanity/cli-core/ux')>('@sanity/cli-core/ux')
  return {
    ...actual,
    confirm: vi.fn(),
  }
})

const aStudio = (overrides: Partial<Parameters<typeof toApplicationsApiApplication>[0]> = {}) => ({
  appHost: 'my-host',
  createdAt: '2024-01-01T00:00:00Z',
  id: 'app-id',
  projectId: 'test',
  title: 'My Studio',
  type: 'studio' as const,
  updatedAt: '2024-01-01T00:00:00Z',
  urlType: 'internal' as const,
  ...overrides,
})

const aCoreApp = (overrides: Partial<Parameters<typeof toApplicationsApiApplication>[0]> = {}) => ({
  appHost: 'core-host',
  createdAt: '2024-01-01T00:00:00Z',
  id: 'core-id',
  title: null,
  type: 'coreApp' as const,
  updatedAt: '2024-01-01T00:00:00Z',
  urlType: 'internal' as const,
  ...overrides,
})

describe('#undeploy', () => {
  afterEach(() => {
    vi.clearAllMocks()
    hasBlueprintConfig.mockReset()
    const pending = pendingMocks()
    cleanAll()
    expect(pending, 'pending mocks').toEqual([])
  })

  test.each([{flags: ['--blueprints', '--yes']}, {flags: ['--blueprints', '--dry-run']}])(
    'directs Blueprints users to plan and deploy with $flags',
    async ({flags}) => {
      hasBlueprintConfig.mockReturnValue(true)

      const {error} = await testCommand(UndeployCommand, flags, {
        mocks: {cliConfig: {}, isInteractive: false},
      })

      expect(error?.message).toContain('sanity blueprints plan')
      expect(error?.message).toContain('sanity blueprints deploy')
      expect(error?.message).toContain('--no-blueprints')
      expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
      expect(confirm).not.toHaveBeenCalled()
    },
  )

  test('undeploys studio when studioHost is configured', async () => {
    hasBlueprintConfig.mockReturnValue(true)
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        slug: 'my-host',
        type: 'studio',
      },
      uri: '/projects/test/applications',
    }).reply(200, toApplicationsApiList([aStudio()]))

    mockApi({
      apiVersion: 'vX',
      method: 'delete',
      uri: '/applications/app-id',
    }).reply(200)

    const {stdout} = await testCommand(UndeployCommand, ['--no-blueprints', '--yes'], {
      mocks: {
        cliConfig: {
          api: {projectId: 'test'},
          studioHost: 'my-host',
        },
        isInteractive: true,
        token: 'test-token',
      },
    })

    expect(stdout).toContain('Studio undeploy scheduled')
  })

  test('surfaces an error when the applications API rejects the delete', async () => {
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        slug: 'my-host',
        type: 'studio',
      },
      uri: '/projects/test/applications',
    }).reply(200, toApplicationsApiList([aStudio()]))

    mockApi({
      apiVersion: 'vX',
      method: 'delete',
      uri: '/applications/app-id',
    }).reply(404, {message: 'Not found'})

    const {error} = await testCommand(UndeployCommand, ['--yes'], {
      mocks: {
        cliConfig: {
          api: {projectId: 'test'},
          studioHost: 'my-host',
        },
        isInteractive: true,
        token: 'test-token',
      },
    })

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('Not found')
  })

  test('undeploys application when app id is configured', async () => {
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: '/applications/core-id',
    }).reply(200, toApplicationsApiApplication(aCoreApp()))

    mockApi({
      apiVersion: 'vX',
      method: 'delete',
      uri: '/applications/core-id',
    }).reply(200)

    const {stdout} = await testCommand(UndeployCommand, ['--yes'], {
      mocks: {
        cliConfig: {
          app: {},
          deployment: {appId: 'core-id'},
        },
        isInteractive: true,
        token: 'test-token',
      },
    })

    expect(stdout).toContain('Application undeploy scheduled')
  })

  test('does nothing if no application found', async () => {
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        slug: 'my-host',
        type: 'studio',
      },
      uri: '/projects/test/applications',
    }).reply(200, toApplicationsApiList([]))

    const {stdout} = await testCommand(UndeployCommand, ['--yes'], {
      mocks: {
        cliConfig: {
          api: {projectId: 'test'},
          studioHost: 'my-host',
        },
        token: 'test-token',
      },
    })

    expect(stdout).toContain('Nothing to undeploy')
  })

  test('does nothing if no application found (app config)', async () => {
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: '/applications/core-id',
    }).reply(404)

    const {stdout} = await testCommand(UndeployCommand, ['--yes'], {
      mocks: {
        cliConfig: {
          app: {},
          deployment: {appId: 'core-id'},
        },
        isInteractive: true,
        token: 'test-token',
      },
    })

    expect(stdout).toContain('Application with the given ID does not exist.')
    expect(stdout).toContain('Nothing to undeploy.')
  })

  test('does nothing if studioHost and app ID are missing', async () => {
    const {stdout} = await testCommand(UndeployCommand, ['--yes'], {
      mocks: {
        cliConfig: {
          api: {projectId: 'test'},
        },
        token: 'test-token',
      },
    })

    expect(stdout).toContain('No studio hostname configured')
    expect(stdout).toContain('Nothing to undeploy')
  })

  test('does nothing if appId is missing', async () => {
    const {stdout} = await testCommand(UndeployCommand, ['--yes'], {
      mocks: {
        cliConfig: {
          app: {},
        },
        token: 'test-token',
      },
    })

    expect(stdout).toContain('No `deployment.appId` configured')
    expect(stdout).toContain('Nothing to undeploy')
  })

  test('does not undeploy if prompt is rejected', async () => {
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        slug: 'my-host',
        type: 'studio',
      },
      uri: '/projects/test/applications',
    }).reply(200, toApplicationsApiList([aStudio()]))

    vi.mocked(confirm).mockResolvedValueOnce(false)

    const {error} = await testCommand(UndeployCommand, [], {
      mocks: {
        cliConfig: {
          api: {projectId: 'test'},
          studioHost: 'my-host',
        },
        isInteractive: true,
        token: 'test-token',
      },
    })

    expect(error?.oclif?.exit).toBe(exitCodes.USER_ABORT)
  })

  test('requires --yes before prompting in unattended mode', async () => {
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        slug: 'my-host',
        type: 'studio',
      },
      uri: '/projects/test/applications',
    }).reply(200, toApplicationsApiList([aStudio()]))

    const {error} = await testCommand(UndeployCommand, [], {
      mocks: {
        cliConfig: {api: {projectId: 'test'}, studioHost: 'my-host'},
        isInteractive: false,
        token: 'test-token',
      },
    })

    expect(error?.message).toContain('Pass --yes to continue')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    expect(confirm).not.toHaveBeenCalled()
  })

  test('undeploys if prompt is accepted', async () => {
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        slug: 'my-host',
        type: 'studio',
      },
      uri: '/projects/test/applications',
    }).reply(200, toApplicationsApiList([aStudio()]))

    mockApi({
      apiVersion: 'vX',
      method: 'delete',
      uri: '/applications/app-id',
    }).reply(200)

    vi.mocked(confirm).mockResolvedValueOnce(true)

    const {stdout} = await testCommand(UndeployCommand, [], {
      mocks: {
        cliConfig: {
          api: {projectId: 'test'},
          studioHost: 'my-host',
        },
        isInteractive: true,
        token: 'test-token',
      },
    })

    expect(stdout).toContain('Studio undeploy scheduled')
  })

  test('undeploys app if prompt is accepted (app config)', async () => {
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: '/applications/core-id',
    }).reply(200, toApplicationsApiApplication(aCoreApp({title: 'core-app'})))

    mockApi({
      apiVersion: 'vX',
      method: 'delete',
      uri: '/applications/core-id',
    }).reply(200)

    vi.mocked(confirm).mockResolvedValueOnce(true)

    const {stdout} = await testCommand(UndeployCommand, [], {
      mocks: {
        cliConfig: {
          app: {},
          deployment: {appId: 'core-id'},
        },
        isInteractive: true,
        token: 'test-token',
      },
    })

    expect(stdout).toContain('Application undeploy scheduled')
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringMatching(
          /This will undeploy the following application:.*Title:.*core-app.*ID:.*core-id/s,
        ),
      }),
    )
  })

  test('undeploys app with missing title and reports using fallback value', async () => {
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: '/applications/core-id',
    }).reply(200, toApplicationsApiApplication(aCoreApp()))

    mockApi({
      apiVersion: 'vX',
      method: 'delete',
      uri: '/applications/core-id',
    }).reply(200)

    vi.mocked(confirm).mockResolvedValueOnce(true)

    const {stdout} = await testCommand(UndeployCommand, [], {
      mocks: {
        cliConfig: {
          app: {},
          deployment: {appId: 'core-id'},
        },
        isInteractive: true,
        token: 'test-token',
      },
    })

    expect(stdout).toContain('Application undeploy scheduled')
    expect(stdout).toContain('your application')
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringMatching(/\(untitled application\)/),
      }),
    )
  })

  test('handles generic errors', async () => {
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        slug: 'my-host',
        type: 'studio',
      },
      uri: '/projects/test/applications',
    }).reply(500, {message: 'Generic error'})

    const {error, stderr} = await testCommand(UndeployCommand, ['--yes'], {
      mocks: {
        cliConfig: {
          api: {projectId: 'test'},
          studioHost: 'my-host',
        },
        token: 'test-token',
      },
    })

    expect(error?.message).toContain('Generic error')
    expect(stderr).toContain('Checking application info')
  })

  test('undeploys studio using deployment.appId', async () => {
    const appHost = 'my-studio'

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: '/projects/test/applications/app-id',
    }).reply(200, toApplicationsApiApplication(aStudio({appHost})))

    mockApi({
      apiVersion: 'vX',
      method: 'delete',
      uri: '/applications/app-id',
    }).reply(200)

    const {stdout} = await testCommand(UndeployCommand, ['--yes'], {
      mocks: {
        cliConfig: {
          api: {projectId: 'test'},
          deployment: {appId: 'app-id'},
        },
        token: 'test-token',
      },
    })

    expect(stdout).toContain('Studio undeploy scheduled')
  })

  test('prioritizes deployment.appId over studioHost when both are configured', async () => {
    const appHost = 'my-host'

    // Should call by appId, NOT by appHost
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: '/projects/test/applications/app-id',
    }).reply(200, toApplicationsApiApplication(aStudio({appHost})))

    mockApi({
      apiVersion: 'vX',
      method: 'delete',
      uri: '/applications/app-id',
    }).reply(200)

    const {stdout} = await testCommand(UndeployCommand, ['--yes'], {
      mocks: {
        cliConfig: {
          api: {projectId: 'test'},
          deployment: {appId: 'app-id'},
          studioHost: 'my-host',
        },
        token: 'test-token',
      },
    })

    expect(stdout).toContain('Studio undeploy scheduled')
  })

  test('dry run reports the studio without deleting it', async () => {
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        slug: 'my-host',
        type: 'studio',
      },
      uri: '/projects/test/applications',
    }).reply(200, toApplicationsApiList([aStudio()]))

    const {stdout} = await testCommand(UndeployCommand, ['--dry-run'], {
      mocks: {
        cliConfig: {
          api: {projectId: 'test'},
          studioHost: 'my-host',
        },
        token: 'test-token',
      },
    })

    // No DELETE mock is registered: the afterEach pending-mocks assertion
    // proves a dry run never calls it.
    expect(confirm).not.toHaveBeenCalled()
    expect(stdout).toContain('Dry run — no changes made.')
    expect(stdout).toContain('Undeploys studio https://my-host.sanity.studio')
  })

  test('dry run reports the application without deleting it', async () => {
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: '/applications/core-id',
    }).reply(
      200,
      toApplicationsApiApplication(aCoreApp({organizationId: 'org-id', title: 'core-app'})),
    )

    const {stdout} = await testCommand(UndeployCommand, ['--dry-run'], {
      mocks: {
        cliConfig: {
          app: {},
          deployment: {appId: 'core-id'},
        },
        token: 'test-token',
      },
    })

    expect(stdout).toContain('Dry run — no changes made.')
    expect(stdout).toContain('Undeploys application "core-app" (core-id)')
  })

  test('dry run with nothing to undeploy exits cleanly', async () => {
    const {stdout} = await testCommand(UndeployCommand, ['--dry-run'], {
      mocks: {
        cliConfig: {
          api: {projectId: 'test'},
        },
        token: 'test-token',
      },
    })

    expect(stdout).toContain('Dry run — no changes made.')
    expect(stdout).toContain('No studio hostname configured')
    expect(stdout).toContain('Nothing to undeploy.')
  })

  test('dry run exits non-zero when the target cannot be resolved', async () => {
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        slug: 'my-host',
        type: 'studio',
      },
      uri: '/projects/test/applications',
    }).reply(500, {message: 'Generic error'})

    const {error, stdout} = await testCommand(UndeployCommand, ['--dry-run'], {
      mocks: {
        cliConfig: {
          api: {projectId: 'test'},
          studioHost: 'my-host',
        },
        token: 'test-token',
      },
    })

    expect(stdout).toContain('Studio can not be undeployed.')
    expect(stdout).toContain('Generic error')
    expect(error?.message).toContain('Undeploy blocked by failing checks.')
  })

  test('dry run with --json emits the plan as JSON', async () => {
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        slug: 'my-host',
        type: 'studio',
      },
      uri: '/projects/test/applications',
    }).reply(200, toApplicationsApiList([aStudio()]))

    const {stdout} = await testCommand(UndeployCommand, ['--dry-run', '--json'], {
      mocks: {
        cliConfig: {
          api: {projectId: 'test'},
          studioHost: 'my-host',
        },
        token: 'test-token',
      },
    })

    const payload = JSON.parse(stdout)
    expect(payload.canUndeploy).toBe(true)
    expect(payload.payload).toEqual({appId: 'app-id', type: 'studio'})
    expect(payload.url).toBe('https://my-host.sanity.studio')
    // A plain studio has no workbench data, at either level of the output
    expect(Object.keys(payload).toSorted()).toEqual([
      'application',
      'canUndeploy',
      'deletes',
      'errors',
      'payload',
      'reason',
      'url',
      'warnings',
    ])
  })

  test('--json with --yes undeploys and emits the result envelope', async () => {
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        slug: 'my-host',
        type: 'studio',
      },
      uri: '/projects/test/applications',
    }).reply(200, toApplicationsApiList([aStudio()]))

    mockApi({
      apiVersion: 'vX',
      method: 'delete',
      uri: '/applications/app-id',
    }).reply(200)

    const {stdout} = await testCommand(UndeployCommand, ['--json', '--yes'], {
      mocks: {
        cliConfig: {
          api: {projectId: 'test'},
          studioHost: 'my-host',
        },
        token: 'test-token',
      },
    })

    const payload = JSON.parse(stdout)
    expect(payload.undeployed).toBe(true)
    expect(payload.payload.appId).toBe('app-id')
  })

  test('--json without --yes reports the required confirmation as JSON', async () => {
    const previousExitCode = process.exitCode
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        slug: 'my-host',
        type: 'studio',
      },
      uri: '/projects/test/applications',
    }).reply(200, toApplicationsApiList([aStudio()]))

    const {stdout} = await testCommand(UndeployCommand, ['--json'], {
      mocks: {
        cliConfig: {
          api: {projectId: 'test'},
          studioHost: 'my-host',
        },
        token: 'test-token',
      },
    })

    expect(confirm).not.toHaveBeenCalled()
    const payload = JSON.parse(stdout)
    expect(payload).toEqual({
      application: null,
      error: {
        message: 'Undeploy requires confirmation. Pass --yes to continue.',
      },
      payload: null,
      reason: 'Undeploy requires confirmation. Pass --yes to continue.',
      undeployed: false,
    })
    expect(process.exitCode).toBe(exitCodes.USAGE_ERROR)
    process.exitCode = previousExitCode
  })

  test('workbench app dry run resolves the Brett application', async () => {
    mockApi({
      apiVersion: 'vX',
      uri: '/applications/wb-app-1',
    }).reply(200, {
      id: 'wb-app-1',
      organizationId: 'org-1',
      slug: 'my-app-x1',
      title: 'My App',
      type: 'coreApp',
    })

    const {stdout} = await testCommand(UndeployCommand, ['--dry-run'], {
      mocks: {
        cliConfig: {
          app: defineApplication({
            entry: './src/App.tsx',
            organizationId: 'org-1',
            slug: 'my-app-x1',
            title: 'My App',
          }),
          deployment: {appId: 'wb-app-1'},
        },
        token: 'test-token',
      },
    })

    expect(stdout).toContain('Undeploys application "My App" (wb-app-1)')
  })

  test('workbench app undeploys through the applications API', async () => {
    // Looked up twice: once for the Dashboard URL, once for the summary.
    mockApi({apiVersion: 'v2026-11-27', uri: '/organizations/org-1'})
      .times(2)
      .reply(200, {name: 'Acme', slug: null})
    mockApi({uri: '/users/me'}).reply(200, {name: 'Sam'})
    mockApi({
      apiVersion: 'vX',
      uri: '/applications/wb-app-1',
    }).reply(200, {
      id: 'wb-app-1',
      organizationId: 'org-1',
      slug: 'my-app-x1',
      title: 'My App',
      type: 'coreApp',
    })

    mockApi({
      apiVersion: 'vX',
      method: 'delete',
      uri: '/applications/wb-app-1',
    }).reply(200, {deleted: true})

    const {stdout} = await testCommand(UndeployCommand, ['--json', '--yes'], {
      mocks: {
        cliConfig: {
          app: defineApplication({
            entry: './src/App.tsx',
            organizationId: 'org-1',
            slug: 'my-app-x1',
            title: 'My App',
          }),
          deployment: {appId: 'wb-app-1'},
        },
        token: 'test-token',
      },
    })

    const payload = JSON.parse(stdout)
    expect(payload.undeployed).toBe(true)
    expect(payload.deletes).toBe('application')
    expect(payload.payload).toMatchObject({appId: 'wb-app-1'})
    expect(payload.url).toBe('https://org-1.sanity.run/applications/my-app-x1')
    expect(payload.application).toMatchObject({id: 'wb-app-1', slug: 'my-app-x1'})
    expect(payload).toMatchObject({
      organizationId: 'org-1',
      organizationName: 'Acme',
      undeployedBy: 'Sam',
    })
  })

  test('undeploys the workbench app and prints the organization summary', async () => {
    // Looked up twice: once for the Dashboard URL, once for the summary.
    mockApi({apiVersion: 'v2026-11-27', uri: '/organizations/org-1'})
      .times(2)
      .reply(200, {name: 'Acme', slug: 'acme'})
    mockApi({uri: '/users/me'}).reply(200, {name: 'Sam'})
    mockApi({apiVersion: 'vX', uri: '/applications/wb-app-1'}).reply(200, {
      id: 'wb-app-1',
      organizationId: 'org-1',
      slug: 'my-app-x1',
      title: 'My App',
      type: 'coreApp',
    })
    mockApi({apiVersion: 'vX', method: 'delete', uri: '/applications/wb-app-1'}).reply(200, {
      deleted: true,
    })

    const {stdout} = await testCommand(UndeployCommand, ['--yes'], {
      mocks: {
        cliConfig: {
          app: defineApplication({
            entry: './src/App.tsx',
            organizationId: 'org-1',
            slug: 'my-app-x1',
            title: 'My App',
          }),
          deployment: {appId: 'wb-app-1'},
        },
        token: 'test-token',
      },
    })

    expect(stdout).toContain('My App undeployed in')
    expect(stdout).toContain('Organization  Acme')
    expect(stdout).toMatch(/URL\s+\S*https:\/\/acme\.sanity\.run\S*\n/)
    expect(stdout).toContain('Version       removed just now by Sam')
    expect(stdout).toContain('Deleted My App.')
    expect(stdout).not.toContain('undeploy scheduled')
  })

  test('media library dry run reports the Media Library configuration', async () => {
    mockApi({
      apiVersion: 'vX',
      query: {limit: 'none', organizationId: 'org-1'},
      uri: '/installations',
    }).reply(200, installationsResponse([anInstallation({id: 'inst-1', name: 'media-library'})]))

    mockApi({
      apiVersion: 'vX',
      query: {limit: 'none'},
      uri: '/installations/inst-1/configs',
    }).reply(200, {
      data: [
        {
          createdAt: '2024-01-01T00:00:00Z',
          deployedBy: 'gustav@sanity.io',
          id: 'cfg-1',
          isActive: true,
          version: '1.0.0',
        },
      ],
    })

    const {stdout} = await testCommand(UndeployCommand, ['--dry-run'], {
      mocks: {
        cliConfig: {
          app: unstable_defineMediaLibrary({
            fields: [{name: 'alt', src: './src/alt.ts', title: 'Alt text'}],
            organizationId: 'org-1',
          }),
        },
        token: 'test-token',
      },
    })

    expect(stdout).toContain('Undeploys the Media Library configuration')
    expect(stdout).not.toContain('1.0.0')
    expect(stdout).toContain('Alt text (alt): ./src/alt.ts')
    expect(stdout).not.toContain('Config snapshots')
  })

  test('undeploys the media library configuration and prints the organization summary', async () => {
    // Looked up twice: once for the Dashboard URL, once for the summary.
    mockApi({apiVersion: 'v2026-11-27', uri: '/organizations/org-1'})
      .times(2)
      .reply(200, {name: 'Acme', slug: null})
    mockApi({uri: '/users/me'}).optionally().reply(200, {name: 'Sam'})
    mockApi({
      apiVersion: 'vX',
      query: {limit: 'none', organizationId: 'org-1'},
      uri: '/installations',
    }).reply(200, installationsResponse([anInstallation({id: 'inst-1', name: 'media-library'})]))
    mockApi({
      apiVersion: 'vX',
      query: {limit: 'none'},
      uri: '/installations/inst-1/configs',
    }).reply(200, {
      data: [
        {
          createdAt: '2024-01-01T00:00:00Z',
          deployedBy: 'gustav@sanity.io',
          id: 'cfg-1',
          isActive: true,
          version: '1.0.0',
        },
      ],
    })
    mockApi({
      apiVersion: 'vX',
      method: 'delete',
      uri: '/installations/inst-1/configs/cfg-1',
    }).reply(200, {deleted: true})

    const {stdout} = await testCommand(UndeployCommand, ['--yes'], {
      mocks: {
        cliConfig: {
          app: unstable_defineMediaLibrary({
            fields: [{name: 'alt', src: './src/alt.ts', title: 'Alt text'}],
            organizationId: 'org-1',
          }),
        },
        token: 'test-token',
      },
    })

    expect(stdout).toContain('Media Library configuration undeployed in')
    expect(stdout).toContain('Organization  Acme')
    expect(stdout).toContain('Deleted Media Library configuration.')
  })

  test('dashboard configuration dry run --json carries the config target and its summary', async () => {
    mockApi({
      apiVersion: 'vX',
      query: {organizationId: 'org-1'},
      uri: '/applications/dashboards',
    }).reply(200, {data: [{id: 'dash-1', organizationId: 'org-1'}], nextCursor: null})

    const {stdout} = await testCommand(UndeployCommand, ['--dry-run', '--json'], {
      mocks: {
        cliConfig: {app: defineDashboard({organizationId: 'org-1', src: './src/dashboard.ts'})},
        token: 'test-token',
      },
    })

    expect(JSON.parse(stdout)).toMatchObject({
      canUndeploy: true,
      deletes: 'config',
      payload: {appId: null, config: 'Dashboard configuration: ./src/dashboard.ts'},
    })
  })

  test('dashboard configuration dry run lists the config it deletes', async () => {
    mockApi({
      apiVersion: 'vX',
      query: {organizationId: 'org-1'},
      uri: '/applications/dashboards',
    }).reply(200, {data: [{id: 'dash-1', organizationId: 'org-1'}], nextCursor: null})

    const {stdout} = await testCommand(UndeployCommand, ['--dry-run'], {
      mocks: {
        cliConfig: {app: defineDashboard({organizationId: 'org-1', src: './src/dashboard.ts'})},
        token: 'test-token',
      },
    })

    expect(stdout).toContain('Dashboard configuration: ./src/dashboard.ts')
  })

  test('dashboard configuration dry run reports nothing to undeploy when none is deployed', async () => {
    mockApi({
      apiVersion: 'vX',
      query: {organizationId: 'org-1'},
      uri: '/applications/dashboards',
    }).reply(200, {data: [], nextCursor: null})

    const {stdout} = await testCommand(UndeployCommand, ['--dry-run'], {
      mocks: {
        cliConfig: {app: defineDashboard({organizationId: 'org-1', src: './src/dashboard.ts'})},
        token: 'test-token',
      },
    })

    expect(stdout).toContain('No deployed dashboard configuration for organization "org-1"')
  })

  test('undeploys the dashboard configuration and prints the organization summary', async () => {
    // Looked up twice: once for the Dashboard URL, once for the summary.
    mockApi({apiVersion: 'v2026-11-27', uri: '/organizations/org-1'})
      .times(2)
      .reply(200, {name: 'Acme', slug: null})
    mockApi({uri: '/users/me'}).optionally().reply(200, {name: 'Sam'})
    mockApi({
      apiVersion: 'vX',
      query: {organizationId: 'org-1'},
      uri: '/applications/dashboards',
    }).reply(200, {data: [{id: 'dash-1', organizationId: 'org-1'}], nextCursor: null})
    mockApi({
      apiVersion: 'vX',
      method: 'delete',
      uri: '/applications/dashboards/dash-1',
    }).reply(200, {deleted: true})

    const {stdout} = await testCommand(UndeployCommand, ['--yes'], {
      mocks: {
        cliConfig: {app: defineDashboard({organizationId: 'org-1', src: './src/dashboard.ts'})},
        token: 'test-token',
      },
    })

    expect(stdout).toContain('Dashboard configuration undeployed in')
    expect(stdout).toContain('Organization  Acme')
    expect(stdout).toContain('Deleted Dashboard configuration.')
  })

  test("a dashboard configuration undeploy links the organization's host slug", async () => {
    // Looked up twice: once for the Dashboard URL, once for the summary.
    mockApi({apiVersion: 'v2026-11-27', uri: '/organizations/org-1'})
      .times(2)
      .reply(200, {name: 'Acme', slug: 'acme'})
    mockApi({uri: '/users/me'}).optionally().reply(200, {name: 'Sam'})
    mockApi({
      apiVersion: 'vX',
      query: {organizationId: 'org-1'},
      uri: '/applications/dashboards',
    }).reply(200, {data: [{id: 'dash-1', organizationId: 'org-1'}], nextCursor: null})
    mockApi({
      apiVersion: 'vX',
      method: 'delete',
      uri: '/applications/dashboards/dash-1',
    }).reply(200, {deleted: true})

    const {stdout} = await testCommand(UndeployCommand, ['--yes', '--json'], {
      mocks: {
        cliConfig: {app: defineDashboard({organizationId: 'org-1', src: './src/dashboard.ts'})},
        token: 'test-token',
      },
    })

    expect(JSON.parse(stdout)).toMatchObject({undeployed: true, url: 'https://acme.sanity.run'})
  })

  test('dashboard configuration --json reports the organization and who removed it', async () => {
    // Looked up twice: once for the Dashboard URL, once for the summary.
    mockApi({apiVersion: 'v2026-11-27', uri: '/organizations/org-1'})
      .times(2)
      .reply(200, {name: 'Acme', slug: null})
    mockApi({uri: '/users/me'}).reply(200, {name: 'Sam'})
    mockApi({
      apiVersion: 'vX',
      query: {organizationId: 'org-1'},
      uri: '/applications/dashboards',
    }).reply(200, {data: [{id: 'dash-1', organizationId: 'org-1'}], nextCursor: null})
    mockApi({
      apiVersion: 'vX',
      method: 'delete',
      uri: '/applications/dashboards/dash-1',
    }).reply(200, {deleted: true})

    const {stdout} = await testCommand(UndeployCommand, ['--json', '--yes'], {
      mocks: {
        cliConfig: {app: defineDashboard({organizationId: 'org-1', src: './src/dashboard.ts'})},
        token: 'test-token',
      },
    })

    expect(JSON.parse(stdout)).toMatchObject({
      deletes: 'config',
      organizationId: 'org-1',
      organizationName: 'Acme',
      undeployed: true,
      undeployedBy: 'Sam',
    })
  })

  test('fails when Brett refuses to delete the dashboard configuration', async () => {
    mockApi({
      apiVersion: 'vX',
      query: {organizationId: 'org-1'},
      uri: '/applications/dashboards',
    }).reply(200, {data: [{id: 'dash-1', organizationId: 'org-1'}], nextCursor: null})
    mockApi({
      apiVersion: 'vX',
      method: 'delete',
      uri: '/applications/dashboards/dash-1',
    }).reply(403, {message: 'Missing the "sanity.sdk.applications.deploy" grant'})

    const {error, stdout} = await testCommand(UndeployCommand, ['--yes'], {
      mocks: {
        cliConfig: {app: defineDashboard({organizationId: 'org-1', src: './src/dashboard.ts'})},
        token: 'test-token',
      },
    })

    expect(error?.message).toContain('Missing the "sanity.sdk.applications.deploy" grant')
    expect(stdout).not.toContain('undeployed in')
  })

  test('media library dry run --json carries the structured config target', async () => {
    mockApi({
      apiVersion: 'vX',
      query: {limit: 'none', organizationId: 'org-1'},
      uri: '/installations',
    }).reply(200, installationsResponse([anInstallation({id: 'inst-1', name: 'media-library'})]))

    mockApi({
      apiVersion: 'vX',
      query: {limit: 'none'},
      uri: '/installations/inst-1/configs',
    }).reply(200, {
      data: [
        {
          createdAt: '2024-01-01T00:00:00Z',
          deployedBy: 'gustav@sanity.io',
          id: 'cfg-1',
          isActive: true,
          version: '1.0.0',
        },
      ],
    })

    const {stdout} = await testCommand(UndeployCommand, ['--dry-run', '--json'], {
      mocks: {
        cliConfig: {
          app: unstable_defineMediaLibrary({
            fields: [{name: 'alt', src: './src/alt.ts', title: 'Alt text'}],
            organizationId: 'org-1',
          }),
        },
        token: 'test-token',
      },
    })

    const payload = JSON.parse(stdout)
    expect(payload.canUndeploy).toBe(true)
    expect(payload.deletes).toBe('config')
    expect(payload.payload.config).toContain('Media library fields')
    expect(payload.payload.fields).toBeUndefined()
    expect(payload.payload.installationId).toBeUndefined()
    expect(payload.payload.isSingleton).toBeUndefined()
  })

  test('handles error when deployment.appId does not exist for the org', async () => {
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: '/projects/test/applications/non-existent-app-id',
    }).reply(404, {
      message: 'Application not found',
    })

    const {stdout} = await testCommand(UndeployCommand, ['--yes'], {
      mocks: {
        cliConfig: {
          api: {projectId: 'test'},
          deployment: {appId: 'non-existent-app-id'},
        },
        token: 'test-token',
      },
    })

    expect(stdout).toContain('Your project has not been assigned an app ID or a studio hostname')
    expect(stdout).toContain('Nothing to undeploy')
  })

  describe('with an app ID argument', () => {
    test('undeploys the given studio unattended with --yes', async () => {
      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {include: 'config.studio'},
        uri: '/projects/test/applications/arg-id',
      }).reply(200, toApplicationsApiApplication(aStudio({appHost: 'arg-host', id: 'arg-id'})))

      mockApi({
        apiVersion: 'vX',
        method: 'delete',
        uri: '/applications/arg-id',
      }).reply(200)

      const {error, stderr, stdout} = await testCommand(UndeployCommand, ['arg-id', '--yes'], {
        mocks: {
          cliConfig: {api: {projectId: 'test'}},
          isInteractive: false,
          token: 'test-token',
        },
      })

      expect(error).toBeUndefined()
      expect(confirm).not.toHaveBeenCalled()
      expect(stdout).toContain('Studio undeploy scheduled')
      expect(stderr).not.toContain('instead of')
    })

    test('undeploys the given application when none is configured', async () => {
      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {include: 'config.studio'},
        uri: '/applications/arg-id',
      }).reply(200, toApplicationsApiApplication(aCoreApp({id: 'arg-id', title: 'Arg App'})))

      mockApi({
        apiVersion: 'vX',
        method: 'delete',
        uri: '/applications/arg-id',
      }).reply(200)

      const {stdout} = await testCommand(UndeployCommand, ['arg-id', '--yes'], {
        mocks: {
          cliConfig: {app: {}},
          isInteractive: false,
          token: 'test-token',
        },
      })

      expect(stdout).toContain('Application undeploy scheduled')
    })

    test('prefers the argument over deployment.appId and warns', async () => {
      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {include: 'config.studio'},
        uri: '/applications/arg-id',
      }).reply(200, toApplicationsApiApplication(aCoreApp({id: 'arg-id'})))

      mockApi({
        apiVersion: 'vX',
        method: 'delete',
        uri: '/applications/arg-id',
      }).reply(200)

      const {stderr, stdout} = await testCommand(UndeployCommand, ['arg-id', '--yes'], {
        mocks: {
          cliConfig: {app: {}, deployment: {appId: 'config-id'}},
          token: 'test-token',
        },
      })

      expect(stderr).toMatch(/Using app ID "arg-id" instead of[\s›]+"config-id"/)
      expect(stdout).toContain('Application undeploy scheduled')
    })

    test('prefers the argument over the deprecated app.id and warns', async () => {
      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {include: 'config.studio'},
        uri: '/applications/arg-id',
      }).reply(404)

      const {stderr, stdout} = await testCommand(UndeployCommand, ['arg-id', '--yes'], {
        mocks: {
          cliConfig: {app: {id: 'old-id'}},
          token: 'test-token',
        },
      })

      expect(stderr).toContain('Using app ID "arg-id" instead of "old-id"')
      expect(stdout).toContain('Nothing to undeploy')
    })

    test('does not warn when the argument matches deployment.appId', async () => {
      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {include: 'config.studio'},
        uri: '/projects/test/applications/same-id',
      }).reply(404)

      const {stderr} = await testCommand(UndeployCommand, ['same-id', '--yes'], {
        mocks: {
          cliConfig: {api: {projectId: 'test'}, deployment: {appId: 'same-id'}},
          token: 'test-token',
        },
      })

      expect(stderr).not.toContain('instead of')
    })

    test('prefers the argument over studioHost and suppresses warnings in JSON mode', async () => {
      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {include: 'config.studio'},
        uri: '/projects/test/applications/arg-id',
      }).reply(200, toApplicationsApiApplication(aStudio({appHost: 'arg-host', id: 'arg-id'})))

      mockApi({
        apiVersion: 'vX',
        method: 'delete',
        uri: '/applications/arg-id',
      }).reply(200)

      const {stderr, stdout} = await testCommand(UndeployCommand, ['arg-id', '--json', '--yes'], {
        mocks: {
          cliConfig: {api: {projectId: 'test'}, studioHost: 'my-host'},
          token: 'test-token',
        },
      })

      expect(stderr).not.toContain('Using app ID')
      const payload = JSON.parse(stdout)
      expect(payload.undeployed).toBe(true)
      expect(payload.url).toBe('https://arg-host.sanity.studio')
    })

    test('undeploys the given workbench application', async () => {
      mockApi({
        apiVersion: 'vX',
        uri: '/applications/arg-id',
      }).reply(200, {
        id: 'arg-id',
        organizationId: 'org-1',
        slug: 'my-app-x1',
        title: 'My App',
        type: 'coreApp',
      })

      const {stdout} = await testCommand(UndeployCommand, ['arg-id', '--dry-run'], {
        mocks: {
          cliConfig: {
            app: defineApplication({
              entry: './src/App.tsx',
              organizationId: 'org-1',
              slug: 'my-app-x1',
              title: 'My App',
            }),
          },
          token: 'test-token',
        },
      })

      expect(stdout).toContain('Undeploys application "My App" (arg-id)')
    })

    test('rejects an app ID for a config undeploy', async () => {
      const {error} = await testCommand(UndeployCommand, ['arg-id', '--yes'], {
        mocks: {
          cliConfig: {
            app: unstable_defineMediaLibrary({
              fields: [{name: 'alt', src: './src/alt.ts', title: 'Alt text'}],
              organizationId: 'org-1',
            }),
          },
          token: 'test-token',
        },
      })

      expect(error?.message).toContain('An app ID cannot be used to undeploy a config')
      expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    })
  })
})
