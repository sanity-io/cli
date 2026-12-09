import {type CliConfig, exitCodes, studioWorkerTask} from '@sanity/cli-core'
import {input, select} from '@sanity/cli-core/ux'
import {mockApi, testCommand, testFixture} from '@sanity/cli-test'
import {defineApplication} from '@sanity/workbench-cli'
import {cleanAll, pendingMocks} from 'nock'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {buildStudio} from '../../../src/actions/build/buildStudio.js'
import {checkDir} from '../../../src/actions/deploy/checkDir.js'
import {DeployCommand} from '../../../src/commands/deploy.js'
import {USER_APPLICATIONS_API_VERSION} from '../../../src/services/userApplications.js'
import {APPLICATIONS_API_VERSION, toApplicationsApiList} from '../../helpers/applicationsApi.js'

const mockGetLocalPackageVersion = vi.hoisted(() => vi.fn())
const mockCreateStudio = vi.hoisted(() => vi.fn())
const mockDeployWorkbenchApp = vi.hoisted(() => vi.fn())
const mockReadBuiltManifest = vi.hoisted(() => vi.fn())

vi.mock(import('@sanity/workbench-cli/build'), async (importOriginal) => ({
  ...(await importOriginal()),
  readBuiltManifest: mockReadBuiltManifest,
}))

vi.mock(import('@sanity/workbench-cli/deploy'), async (importOriginal) => ({
  ...(await importOriginal()),
  confirmDashboard2Replacement: vi.fn(),
  createStudio: mockCreateStudio,
  deployWorkbenchApp: mockDeployWorkbenchApp,
  listApplications: vi.fn(async () => []),
}))

vi.mock('../../../src/actions/build/buildStudio.js', () => ({
  buildStudio: vi.fn(),
}))

vi.mock('../../../src/actions/deploy/checkDir.js', () => ({
  checkDir: vi.fn(),
}))

vi.mock('@sanity/cli-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sanity/cli-core')>()
  return {
    ...actual,
    getCliTelemetry: vi.fn().mockReturnValue({
      trace: vi.fn().mockReturnValue({
        complete: vi.fn(),
        error: vi.fn(),
        start: vi.fn(),
      }),
    }),
    getLocalPackageVersion: mockGetLocalPackageVersion,
    studioWorkerTask: vi.fn(),
  }
})

vi.mock('@sanity/cli-core/ux', async () => {
  const actual = await vi.importActual<typeof import('@sanity/cli-core/ux')>('@sanity/cli-core/ux')
  return {
    ...actual,
    input: vi.fn(),
    select: vi.fn(),
  }
})

vi.mock('../../../src/util/dirIsEmptyOrNonExistent.js', () => ({
  dirIsEmptyOrNonExistent: vi.fn(() => true),
}))

vi.mock('tar', () => ({
  c: vi.fn(() => new Response('').body),
}))

const mockStudioWorkerTask = vi.mocked(studioWorkerTask)
const mockSelect = vi.mocked(select)
const mockInput = vi.mocked(input)
const mockCheckDir = vi.mocked(checkDir)
const mockBuildStudio = vi.mocked(buildStudio)

describe('#deploy studio (external)', () => {
  beforeEach(async () => {
    // Set up default mocks
    mockGetLocalPackageVersion.mockImplementation(async (moduleName) => {
      if (moduleName === 'sanity') return '3.0.0'
      return null
    })
    mockCheckDir.mockResolvedValue()
    mockStudioWorkerTask.mockResolvedValue({
      studioManifest: {
        buildId: '"test-build-id"',
        bundleVersion: '3.0.0',
        createdAt: '2024-01-01T00:00:00.000Z',
        workspaces: [
          {
            basePath: '/',
            dataset: 'test',
            name: 'default',
            projectId: 'test-project-id',
            schemaDescriptorId: 'test-descriptor',
            title: 'Test',
          },
        ],
      },
      type: 'success',
    })
  })

  afterEach(() => {
    vi.clearAllMocks()
    const pending = pendingMocks()
    cleanAll()
    expect(pending, 'pending mocks').toEqual([])
  })

  test('should register external studio with studioHost URL', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const projectId = 'test-project-id'
    const studioHost = 'https://studio.example.com'
    const studioAppId = 'external-app-id'
    const deploymentId = 'deployment-id'

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        externalUrl: studioHost,
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        type: 'studio',
      },
      uri: `/projects/${projectId}/applications`,
    }).reply(
      200,
      toApplicationsApiList([
        {
          appHost: studioHost,
          createdAt: '2024-01-01T00:00:00Z',
          id: studioAppId,
          projectId,
          title: 'External Studio',
          type: 'studio',
          updatedAt: '2024-01-01T00:00:00Z',
          urlType: 'external',
        },
      ]),
    )

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'studio',
      },
      uri: `/projects/${projectId}/user-applications/${studioAppId}/deployments`,
    }).reply(201, {id: deploymentId, location: studioHost}, {location: studioHost})

    const {error, stderr, stdout} = await testCommand(DeployCommand, ['--external'], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          api: {
            projectId,
          },
          studioHost,
        },
      },
    })

    if (error) throw error
    expect(stderr).toContain('Registering studio')
    expect(stdout).toContain('Success! Studio registered')
    expect(mockCheckDir).not.toHaveBeenCalled()
    expect(mockBuildStudio).not.toHaveBeenCalled()
  })

  test('should create external studio when studioHost URL does not exist', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const projectId = 'test-project-id'
    const studioHost = 'https://studio.example.com'
    const studioAppId = 'new-external-app-id'
    const deploymentId = 'deployment-id'

    // The lookup finds no application for this URL
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        externalUrl: studioHost,
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        type: 'studio',
      },
      uri: `/projects/${projectId}/applications`,
    }).reply(200, toApplicationsApiList([]))

    // Create the external app
    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'studio',
      },
      uri: `/projects/${projectId}/user-applications`,
    }).reply(200, {
      appHost: studioHost,
      createdAt: '2024-01-01T00:00:00Z',
      id: studioAppId,
      projectId,
      title: 'External Studio',
      type: 'studio',
      updatedAt: '2024-01-01T00:00:00Z',
      urlType: 'external',
    })

    // Deploy
    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'studio',
      },
      uri: `/projects/${projectId}/user-applications/${studioAppId}/deployments`,
    }).reply(201, {id: deploymentId, location: studioHost}, {location: studioHost})

    const {error, stdout} = await testCommand(DeployCommand, ['--external'], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          api: {
            projectId,
          },
          studioHost,
        },
      },
    })

    if (error) throw error
    expect(stdout).toContain('Registering')
    expect(stdout).toContain('Success! Studio registered')
  })

  test('should prompt for external URL when no studioHost configured', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const projectId = 'test-project-id'
    const externalUrl = 'https://studio.example.com'
    const studioAppId = 'prompted-external-id'
    const deploymentId = 'deployment-id'

    // No apps exist for this project
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio', legacy: 'only', limit: 'none', type: 'studio'},
      uri: `/projects/${projectId}/applications`,
    })
      .once()
      .reply(200, toApplicationsApiList([]))

    // Create the external app via prompt
    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'studio',
      },
      uri: `/projects/${projectId}/user-applications`,
    }).reply(200, {
      appHost: externalUrl,
      createdAt: '2024-01-01T00:00:00Z',
      id: studioAppId,
      projectId,
      title: null,
      type: 'studio',
      updatedAt: '2024-01-01T00:00:00Z',
      urlType: 'external',
    })

    // Deploy
    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'studio',
      },
      uri: `/projects/${projectId}/user-applications/${studioAppId}/deployments`,
    }).reply(201, {id: deploymentId, location: externalUrl}, {location: externalUrl})

    mockInput.mockImplementation(({validate}) => {
      const promise = (async () => {
        if (validate) {
          await validate(externalUrl)
        }
        return externalUrl
      })() as Promise<string> & {cancel: () => void}

      promise.cancel = () => {}
      return promise
    })

    const {error, stdout} = await testCommand(DeployCommand, ['--external'], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          api: {
            projectId,
          },
        },
        isInteractive: true,
      },
    })

    if (error) throw error
    expect(stdout).toContain('Please enter the full URL where your studio is hosted')
    expect(stdout).toContain('Success! Studio registered')
    expect(mockInput).toHaveBeenCalledWith({
      message: 'Studio URL (https://...):',
      validate: expect.any(Function),
    })
  })

  test('should filter apps by urlType when listing external studios', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const projectId = 'test-project-id'
    const externalUrl = 'https://studio.example.com'
    const externalAppId = 'external-app-id'
    const deploymentId = 'deployment-id'

    // Return mixed apps — both internal and external
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio', legacy: 'only', limit: 'none', type: 'studio'},
      uri: `/projects/${projectId}/applications`,
    })
      .once()
      .reply(
        200,
        toApplicationsApiList([
          {
            appHost: 'internal-studio',
            createdAt: '2024-01-01T00:00:00Z',
            id: 'internal-app-id',
            projectId,
            title: 'Internal Studio',
            type: 'studio',
            updatedAt: '2024-01-01T00:00:00Z',
            urlType: 'internal',
          },
          {
            appHost: externalUrl,
            createdAt: '2024-01-01T00:00:00Z',
            id: externalAppId,
            projectId,
            title: 'External Studio',
            type: 'studio',
            updatedAt: '2024-01-01T00:00:00Z',
            urlType: 'external',
          },
        ]),
      )

    // Deploy
    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'studio',
      },
      uri: `/projects/${projectId}/user-applications/${externalAppId}/deployments`,
    }).reply(201, {id: deploymentId, location: externalUrl}, {location: externalUrl})

    // User selects the external studio from filtered list
    mockSelect.mockResolvedValue(externalUrl)

    const {error, stdout} = await testCommand(DeployCommand, ['--external'], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          api: {
            projectId,
          },
        },
        isInteractive: true,
      },
    })

    if (error) throw error
    expect(stdout).toContain('Success! Studio registered')
    // Verify select was called with external-specific messaging
    expect(mockSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Select existing external studio, or register a new one',
      }),
    )
    // Verify only external apps were shown (not internal)
    expect(mockSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        choices: expect.arrayContaining([
          expect.objectContaining({name: 'External Studio', value: externalUrl}),
        ]),
      }),
    )
    expect(mockSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        choices: expect.not.arrayContaining([expect.objectContaining({name: 'Internal Studio'})]),
      }),
    )
  })

  test('should normalize external URL with trailing slash', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const projectId = 'test-project-id'
    const studioHost = 'https://studio.example.com/'
    const normalizedUrl = 'https://studio.example.com'
    const studioAppId = 'external-app-id'
    const deploymentId = 'deployment-id'

    // Lookup with normalized URL
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        externalUrl: normalizedUrl,
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        type: 'studio',
      },
      uri: `/projects/${projectId}/applications`,
    }).reply(
      200,
      toApplicationsApiList([
        {
          appHost: normalizedUrl,
          createdAt: '2024-01-01T00:00:00Z',
          id: studioAppId,
          projectId,
          title: 'External Studio',
          type: 'studio',
          updatedAt: '2024-01-01T00:00:00Z',
          urlType: 'external',
        },
      ]),
    )

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'studio',
      },
      uri: `/projects/${projectId}/user-applications/${studioAppId}/deployments`,
    }).reply(201, {id: deploymentId, location: normalizedUrl}, {location: normalizedUrl})

    const {error, stdout} = await testCommand(DeployCommand, ['--external'], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          api: {
            projectId,
          },
          studioHost,
        },
      },
    })

    if (error) throw error
    expect(stdout).toContain('Success! Studio registered')
  })

  test('should reject invalid external URL in studioHost', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const projectId = 'test-project-id'

    const {error} = await testCommand(DeployCommand, ['--external'], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          api: {
            projectId,
          },
          studioHost: 'ftp://invalid.com',
        },
      },
    })

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('URL must use http or https protocol')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
  })

  describe('--url flag', () => {
    test('should use --url flag as external studio URL', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      const projectId = 'test-project-id'
      const externalUrl = 'https://studio.example.com'
      const studioAppId = 'external-app-id'
      const deploymentId = 'deployment-id'

      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {
          externalUrl: externalUrl,
          include: 'config.studio',
          legacy: 'only',
          limit: 'none',
          type: 'studio',
        },
        uri: `/projects/${projectId}/applications`,
      }).reply(
        200,
        toApplicationsApiList([
          {
            appHost: externalUrl,
            createdAt: '2024-01-01T00:00:00Z',
            id: studioAppId,
            projectId,
            title: 'External Studio',
            type: 'studio',
            updatedAt: '2024-01-01T00:00:00Z',
            urlType: 'external',
          },
        ]),
      )

      mockApi({
        apiVersion: USER_APPLICATIONS_API_VERSION,
        method: 'post',
        query: {appType: 'studio'},
        uri: `/projects/${projectId}/user-applications/${studioAppId}/deployments`,
      }).reply(201, {id: deploymentId, location: externalUrl}, {location: externalUrl})

      const {error, stdout} = await testCommand(
        DeployCommand,
        ['--external', '--url', externalUrl],
        {
          config: {root: cwd},
          mocks: {
            cliConfig: {
              api: {projectId},
            },
          },
        },
      )

      if (error) throw error
      expect(stdout).toContain('Success! Studio registered')
      expect(mockInput).not.toHaveBeenCalled()
      expect(mockSelect).not.toHaveBeenCalled()
    })

    test('should use --url flag with --yes for unattended external deploy', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      const projectId = 'test-project-id'
      const externalUrl = 'https://studio.example.com'
      const studioAppId = 'external-app-id'
      const deploymentId = 'deployment-id'

      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {
          externalUrl: externalUrl,
          include: 'config.studio',
          legacy: 'only',
          limit: 'none',
          type: 'studio',
        },
        uri: `/projects/${projectId}/applications`,
      }).reply(
        200,
        toApplicationsApiList([
          {
            appHost: externalUrl,
            createdAt: '2024-01-01T00:00:00Z',
            id: studioAppId,
            projectId,
            title: 'External Studio',
            type: 'studio',
            updatedAt: '2024-01-01T00:00:00Z',
            urlType: 'external',
          },
        ]),
      )

      mockApi({
        apiVersion: USER_APPLICATIONS_API_VERSION,
        method: 'post',
        query: {appType: 'studio'},
        uri: `/projects/${projectId}/user-applications/${studioAppId}/deployments`,
      }).reply(201, {id: deploymentId, location: externalUrl}, {location: externalUrl})

      const {error, stdout} = await testCommand(
        DeployCommand,
        ['--external', '--yes', '--url', externalUrl],
        {
          config: {root: cwd},
          mocks: {
            cliConfig: {
              api: {projectId},
            },
          },
        },
      )

      if (error) throw error
      expect(stdout).toContain('Success! Studio registered')
      expect(mockInput).not.toHaveBeenCalled()
      expect(mockSelect).not.toHaveBeenCalled()
    })

    test('should --url flag take precedence over studioHost config', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      const projectId = 'test-project-id'
      const flagUrl = 'https://new-studio.example.com'
      const studioAppId = 'external-app-id'
      const deploymentId = 'deployment-id'

      // The --url value should be used for lookup, not the studioHost config
      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {
          externalUrl: flagUrl,
          include: 'config.studio',
          legacy: 'only',
          limit: 'none',
          type: 'studio',
        },
        uri: `/projects/${projectId}/applications`,
      }).reply(
        200,
        toApplicationsApiList([
          {
            appHost: flagUrl,
            createdAt: '2024-01-01T00:00:00Z',
            id: studioAppId,
            projectId,
            title: 'External Studio',
            type: 'studio',
            updatedAt: '2024-01-01T00:00:00Z',
            urlType: 'external',
          },
        ]),
      )

      mockApi({
        apiVersion: USER_APPLICATIONS_API_VERSION,
        method: 'post',
        query: {appType: 'studio'},
        uri: `/projects/${projectId}/user-applications/${studioAppId}/deployments`,
      }).reply(201, {id: deploymentId, location: flagUrl}, {location: flagUrl})

      const {error, stdout} = await testCommand(DeployCommand, ['--external', '--url', flagUrl], {
        config: {root: cwd},
        mocks: {
          cliConfig: {
            api: {projectId},
            studioHost: 'https://old-studio.example.com',
          },
        },
      })

      if (error) throw error
      expect(stdout).toContain('Success! Studio registered')
    })

    test('should reject invalid --url for external deploy', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      const projectId = 'test-project-id'

      const {error} = await testCommand(
        DeployCommand,
        ['--external', '--url', 'ftp://invalid.com'],
        {
          config: {root: cwd},
          mocks: {
            cliConfig: {
              api: {projectId},
            },
          },
        },
      )

      expect(error).toBeInstanceOf(Error)
      expect(error?.message).toContain('URL must use http or https protocol')
      expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    })

    test('should normalize --url with trailing slash for external deploy', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      const projectId = 'test-project-id'
      const normalizedUrl = 'https://studio.example.com'
      const studioAppId = 'external-app-id'
      const deploymentId = 'deployment-id'

      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {
          externalUrl: normalizedUrl,
          include: 'config.studio',
          legacy: 'only',
          limit: 'none',
          type: 'studio',
        },
        uri: `/projects/${projectId}/applications`,
      }).reply(
        200,
        toApplicationsApiList([
          {
            appHost: normalizedUrl,
            createdAt: '2024-01-01T00:00:00Z',
            id: studioAppId,
            projectId,
            title: 'External Studio',
            type: 'studio',
            updatedAt: '2024-01-01T00:00:00Z',
            urlType: 'external',
          },
        ]),
      )

      mockApi({
        apiVersion: USER_APPLICATIONS_API_VERSION,
        method: 'post',
        query: {appType: 'studio'},
        uri: `/projects/${projectId}/user-applications/${studioAppId}/deployments`,
      }).reply(201, {id: deploymentId, location: normalizedUrl}, {location: normalizedUrl})

      const {error, stdout} = await testCommand(
        DeployCommand,
        ['--external', '--url', 'https://studio.example.com/'],
        {
          config: {root: cwd},
          mocks: {
            cliConfig: {
              api: {projectId},
            },
          },
        },
      )

      if (error) throw error
      expect(stdout).toContain('Success! Studio registered')
    })
  })

  describe('unattended mode', () => {
    test('should error when --external --yes used without --url and no studioHost', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      const projectId = 'test-project-id'

      // No apps exist for this project
      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {include: 'config.studio', legacy: 'only', limit: 'none', type: 'studio'},
        uri: `/projects/${projectId}/applications`,
      })
        .once()
        .reply(200, toApplicationsApiList([]))

      const {error} = await testCommand(DeployCommand, ['--external', '--yes'], {
        config: {root: cwd},
        mocks: {
          cliConfig: {
            api: {projectId},
          },
        },
      })

      expect(error).toBeInstanceOf(Error)
      expect(error?.message).toContain('No external studio URL configured')
      expect(error?.message).toContain(
        'Set `studioHost` in sanity.cli.ts, or pass the full URL with --url',
      )
      expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    })

    test('should error when --external --yes with multiple studios and no appId', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      const projectId = 'test-project-id'

      // Return multiple external apps
      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {include: 'config.studio', legacy: 'only', limit: 'none', type: 'studio'},
        uri: `/projects/${projectId}/applications`,
      })
        .once()
        .reply(
          200,
          toApplicationsApiList([
            {
              appHost: 'https://studio-one.example.com',
              createdAt: '2024-01-01T00:00:00Z',
              id: 'app-1',
              projectId,
              title: 'Studio One',
              type: 'studio',
              updatedAt: '2024-01-01T00:00:00Z',
              urlType: 'external',
            },
            {
              appHost: 'https://studio-two.example.com',
              createdAt: '2024-01-01T00:00:00Z',
              id: 'app-2',
              projectId,
              title: 'Studio Two',
              type: 'studio',
              updatedAt: '2024-01-01T00:00:00Z',
              urlType: 'external',
            },
          ]),
        )

      const {error} = await testCommand(DeployCommand, ['--external', '--yes'], {
        config: {root: cwd},
        mocks: {
          cliConfig: {
            api: {projectId},
          },
        },
      })

      expect(error).toBeInstanceOf(Error)
      expect(error?.message).toContain('No external studio URL configured')
      expect(error?.message).toContain(
        'Set `studioHost` in sanity.cli.ts, or pass the full URL with --url',
      )
      expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
      expect(mockSelect).not.toHaveBeenCalled()
    })
  })

  describe('schema and manifest deployment', () => {
    test('should pass isExternal to worker for external deploy', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      const projectId = 'test-project-id'
      const studioHost = 'https://studio.example.com'
      const studioAppId = 'external-app-id'
      const deploymentId = 'deployment-id'

      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {
          externalUrl: studioHost,
          include: 'config.studio',
          legacy: 'only',
          limit: 'none',
          type: 'studio',
        },
        uri: `/projects/${projectId}/applications`,
      }).reply(
        200,
        toApplicationsApiList([
          {
            appHost: studioHost,
            createdAt: '2024-01-01T00:00:00Z',
            id: studioAppId,
            projectId,
            title: 'External Studio',
            type: 'studio',
            updatedAt: '2024-01-01T00:00:00Z',
            urlType: 'external',
          },
        ]),
      )

      mockApi({
        apiVersion: USER_APPLICATIONS_API_VERSION,
        method: 'post',
        query: {appType: 'studio'},
        uri: `/projects/${projectId}/user-applications/${studioAppId}/deployments`,
      }).reply(201, {id: deploymentId, location: studioHost}, {location: studioHost})

      const {error} = await testCommand(DeployCommand, ['--external'], {
        config: {root: cwd},
        mocks: {
          cliConfig: {
            api: {projectId},
            studioHost,
          },
        },
      })

      if (error) throw error
      expect(mockStudioWorkerTask).toHaveBeenCalledWith(
        expect.any(URL),
        expect.objectContaining({
          workerData: expect.objectContaining({
            isExternal: true,
          }),
        }),
      )
      expect(mockBuildStudio).not.toHaveBeenCalled()
      expect(mockCheckDir).not.toHaveBeenCalled()
      expect(mockReadBuiltManifest).not.toHaveBeenCalled()
    })
  })

  describe('defineApplication', () => {
    beforeEach(() => {
      mockApi({apiVersion: 'v2026-11-27', uri: '/organizations/org-1'}).reply(200, {name: 'Acme'})
      mockApi({uri: '/users/me'}).reply(200, {name: 'Sam'})
    })

    test('registers a defineApplication studio at the --url origin', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      // Brand the config as a studio so the deploy command routes it through deployStudio.
      const app = defineApplication({
        organizationId: 'org-1',
        slug: 'test-studio',
        title: 'Test Studio',
      }) as unknown as NonNullable<CliConfig['app']> & {applicationType?: string}
      app.applicationType = 'studio'

      mockCreateStudio.mockResolvedValue({
        application: {
          id: 'studio_new',
          organizationId: 'org-1',
          slug: 'test-studio',
          title: 'Test Studio',
          type: 'studio',
        },
      })
      const mfManifest = {id: 'built'}
      mockBuildStudio.mockResolvedValueOnce({mfManifest})

      const {error, stdout} = await testCommand(
        DeployCommand,
        ['--external', '--url', 'https://studio.example.com'],
        {
          config: {root: cwd},
          mocks: {cliConfig: {api: {projectId: 'test-project-id'}, app} as CliConfig},
        },
      )

      if (error) throw error
      expect(mockCreateStudio).toHaveBeenCalledWith(
        expect.objectContaining({externalUrl: 'https://studio.example.com'}),
      )
      expect(mockDeployWorkbenchApp).toHaveBeenCalledWith(
        expect.objectContaining({isExternal: true, mfManifest}),
      )
      expect(mockReadBuiltManifest).not.toHaveBeenCalled()
      expect(stdout).toMatch(/Organization {2}Acme\n/)
      expect(stdout).toMatch(/Studio {8}Test Studio\n/)
      expect(stdout).toMatch(/Version {7}just now by Sam\n/)
      expect(stdout).toContain('Created Test Studio as a new studio.')
      expect(stdout).toContain('deployment.appId: "studio_new"')
    })

    test('an untitled studio is created with its slug in start case as the title', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      const app = defineApplication({
        organizationId: 'org-1',
        slug: 'test-studio',
      }) as unknown as NonNullable<CliConfig['app']> & {applicationType?: string}
      app.applicationType = 'studio'

      mockCreateStudio.mockResolvedValue({
        application: {
          id: 'studio_new',
          organizationId: 'org-1',
          slug: 'test-studio',
          title: 'Test Studio',
          type: 'studio',
        },
      })
      mockBuildStudio.mockResolvedValueOnce({mfManifest: {id: 'built'}})

      const {error} = await testCommand(
        DeployCommand,
        ['--external', '--url', 'https://studio.example.com'],
        {
          config: {root: cwd},
          mocks: {cliConfig: {api: {projectId: 'test-project-id'}, app} as CliConfig},
        },
      )

      if (error) throw error
      expect(mockCreateStudio).toHaveBeenCalledWith(expect.objectContaining({title: 'Test Studio'}))
      expect(mockDeployWorkbenchApp).toHaveBeenCalledWith(
        expect.objectContaining({title: 'Test Studio'}),
      )
    })

    test('an interactive deploy without an appId redeploys the picked studio without --url', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      const app = defineApplication({
        organizationId: 'org-1',
        slug: 'test-studio',
        title: 'Test Studio',
      }) as unknown as NonNullable<CliConfig['app']> & {applicationType?: string}
      app.applicationType = 'studio'

      const studio = {
        externalUrl: 'https://studio.example.com',
        id: 'studio_existing',
        organizationId: 'org-1',
        slug: 'test-studio',
        title: 'Test Studio',
        type: 'studio',
      }
      mockApi({
        apiVersion: 'vX',
        query: {limit: 'none', organizationId: 'org-1'},
        uri: '/applications',
      }).reply(200, {data: [studio]})
      mockApi({apiVersion: 'vX', uri: '/applications/studio_existing'}).reply(200, studio)
      mockSelect.mockResolvedValue('studio_existing')
      mockBuildStudio.mockResolvedValueOnce({mfManifest: {id: 'built'}})

      const {error, stdout} = await testCommand(DeployCommand, ['--external'], {
        config: {root: cwd},
        mocks: {
          cliConfig: {api: {projectId: 'test-project-id'}, app} as CliConfig,
          isInteractive: true,
        },
      })

      if (error) throw error
      expect(mockCreateStudio).not.toHaveBeenCalled()
      expect(mockBuildStudio).toHaveBeenCalledWith(
        expect.objectContaining({applicationId: 'studio_existing'}),
      )
      expect(mockDeployWorkbenchApp).toHaveBeenCalledWith(
        expect.objectContaining({applicationId: 'studio_existing', isExternal: true}),
      )
      expect(stdout).toContain('Updated Test Studio.')
      expect(stdout).toContain('deployment.appId: "studio_existing"')
    })
  })
})
