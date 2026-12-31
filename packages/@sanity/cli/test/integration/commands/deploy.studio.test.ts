import {mkdir, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {exitCodes, getCliTelemetry, studioWorkerTask} from '@sanity/cli-core'
import {input, select} from '@sanity/cli-core/ux'
import {mockApi, testCommand, testFixture} from '@sanity/cli-test'
import {cleanAll, pendingMocks} from 'nock'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {buildStudio} from '../../../src/actions/build/buildStudio.js'
import {checkDir} from '../../../src/actions/deploy/checkDir.js'
import {DeployCommand} from '../../../src/commands/deploy.js'
import {UndeployCommand} from '../../../src/commands/undeploy.js'
import {USER_APPLICATIONS_API_VERSION} from '../../../src/services/userApplications.js'
import {
  APPLICATIONS_API_VERSION,
  toApplicationsApiApplication,
  toApplicationsApiList,
} from '../../helpers/applicationsApi.js'

const mockGetLocalPackageVersion = vi.hoisted(() => vi.fn())
const mockReadBuiltManifest = vi.hoisted(() => vi.fn())

vi.mock('../../../src/actions/build/buildStudio.js', () => ({
  buildStudio: vi.fn(),
}))

vi.mock('../../../src/actions/deploy/checkDir.js', () => ({
  checkDir: vi.fn(),
}))

vi.mock(import('@sanity/workbench-cli/build'), async (importOriginal) => ({
  ...(await importOriginal()),
  readBuiltManifest: mockReadBuiltManifest,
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
const mockGetCliTelemetry = vi.mocked(getCliTelemetry)
const mockSelect = vi.mocked(select)
const mockInput = vi.mocked(input)
const mockCheckDir = vi.mocked(checkDir)
const mockBuildStudio = vi.mocked(buildStudio)

describe('#deploy studio', () => {
  beforeEach(async () => {
    // Set up default mocks
    mockGetLocalPackageVersion.mockImplementation(async (moduleName) => {
      if (moduleName === 'sanity') return '3.0.0'
      return null
    })
    mockCheckDir.mockResolvedValue()
    mockReadBuiltManifest.mockResolvedValue({id: 'prebuilt'})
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

  test('should handle missing sanity version', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    mockGetLocalPackageVersion.mockResolvedValue(null)

    const {error} = await testCommand(DeployCommand, [], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          studioHost: 'existing-studio',
        },
      },
    })

    expect(error?.message).toContain('Failed to find installed sanity version')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('should handle directory check errors', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const projectId = 'test-project-id'
    const studioHost = 'existing-studio'
    const studioAppId = 'studio-app-id'

    mockCheckDir.mockRejectedValue(new Error('Directory check failed'))

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        slug: studioHost,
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
          title: 'Existing Studio',
          type: 'studio',
          updatedAt: '2024-01-01T00:00:00Z',
          urlType: 'internal',
        },
      ]),
    )

    const {error} = await testCommand(DeployCommand, ['--no-build'], {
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

    // The underlying checkDir failure surfaces verbatim
    expect(error?.message).toContain('Directory check failed')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('should re-deploy studio if it already exists', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const projectId = 'test-project-id'
    const studioHost = 'existing-studio'
    const studioAppId = 'studio-app-id'
    const deploymentId = 'deployment-id'

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        slug: studioHost,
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
          title: 'Existing Studio',
          type: 'studio',
          updatedAt: '2024-01-01T00:00:00Z',
          urlType: 'internal',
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
    }).reply(
      201,
      {id: deploymentId, location: `https://${studioHost}.sanity.studio`},
      {location: `https://${studioHost}.sanity.studio`},
    )

    const {error, stderr, stdout} = await testCommand(DeployCommand, [], {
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
    expect(stderr).toContain('Checking project info')
    expect(stderr).toContain('Verifying local content')
    expect(stderr).toContain('Deploying to sanity.studio')
    expect(stdout).toContain('Success! Studio deployed')
    expect(stdout).toContain('— "Existing Studio"')
    // The build reports export usage against the deployed application
    expect(mockBuildStudio).toHaveBeenCalledWith(
      expect.objectContaining({applicationId: studioAppId, calledFromDeploy: true}),
    )
  })

  test('deploy and undeploy target the parent Studio from a nested Blueprint checkout', async () => {
    const cwd = await testFixture('basic-studio')
    const projectId = 'test-project-id'
    const studioHost = 'existing-studio'
    const scriptsDir = join(cwd, 'scripts')
    await mkdir(scriptsDir)
    await writeFile(join(scriptsDir, 'sanity.blueprint.ts'), 'export default {}')
    await writeFile(join(scriptsDir, 'sanity.cli.ts'), 'export default {api: {dataset: "staging"}}')
    await writeFile(
      join(cwd, 'sanity.cli.ts'),
      `export default ${JSON.stringify({api: {projectId}, studioHost})}`,
    )
    process.cwd = () => scriptsDir

    const blueprintRun = await testCommand(DeployCommand, ['--blueprints', '--dry-run'], {
      config: {root: cwd},
    })
    expect(blueprintRun.error?.message).toContain('run `sanity blueprints plan`')

    // A built output the deploy would pack.
    await mkdir(join(cwd, 'dist'), {recursive: true})
    await writeFile(join(cwd, 'dist', 'index.html'), '<html></html>')

    // Both dry runs must look up the parent Studio.
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        slug: studioHost,
        type: 'studio',
      },
      uri: `/projects/${projectId}/applications`,
    })
      .twice()
      .reply(
        200,
        toApplicationsApiList([
          {
            appHost: studioHost,
            createdAt: '2024-01-01T00:00:00Z',
            id: 'studio-app-id',
            projectId,
            title: 'Existing Studio',
            type: 'studio',
            updatedAt: '2024-01-01T00:00:00Z',
            urlType: 'internal',
          },
        ]),
      )

    const {error, stdout} = await testCommand(DeployCommand, ['--no-blueprints', '--dry-run'], {
      config: {root: cwd},
      mocks: {token: 'test-token'},
    })

    if (error) throw error
    expect(stdout).toContain('Dry run — no changes made.')
    expect(stdout).toContain('Deploys to existing studio')
    expect(stdout).toContain('This studio can be deployed.')
    expect(stdout).toContain('Files to deploy (')
    expect(stdout).toContain('dist/index.html (')
    expect(stdout).not.toContain('Success! Studio deployed')

    const undeploy = await testCommand(UndeployCommand, ['--no-blueprints', '--dry-run'], {
      config: {root: cwd},
      mocks: {token: 'test-token'},
    })

    if (undeploy.error) throw undeploy.error
    expect(undeploy.stdout).toContain(`Undeploys studio https://${studioHost}.sanity.studio`)
  })

  test('a plain studio collects no workbench data into the --json payload', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const projectId = 'test-project-id'
    const studioHost = 'existing-studio'
    await mkdir(join(cwd, 'dist'), {recursive: true})
    await writeFile(join(cwd, 'dist', 'index.html'), '<html></html>')

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        slug: studioHost,
        type: 'studio',
      },
      uri: `/projects/${projectId}/applications`,
    }).reply(
      200,
      toApplicationsApiList([
        {
          appHost: studioHost,
          createdAt: '2024-01-01T00:00:00Z',
          id: 'studio-app-id',
          projectId,
          title: 'Existing Studio',
          type: 'studio',
          updatedAt: '2024-01-01T00:00:00Z',
          urlType: 'internal',
        },
      ]),
    )

    const {error, stdout} = await testCommand(DeployCommand, ['--dry-run', '--json'], {
      config: {root: cwd},
      mocks: {cliConfig: {api: {projectId}, studioHost}},
    })

    if (error) throw error
    const {payload} = JSON.parse(stdout)
    expect(Object.keys(payload).toSorted()).toEqual([
      'appId',
      'isAutoUpdating',
      'projectId',
      'type',
      'version',
    ])
  })

  test('runs the dry-run build unattended so it cannot prompt', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const projectId = 'test-project-id'
    const studioHost = 'existing-studio'

    await mkdir(join(cwd, 'dist'), {recursive: true})
    await writeFile(join(cwd, 'dist', 'index.html'), '<html></html>')

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        slug: studioHost,
        type: 'studio',
      },
      uri: `/projects/${projectId}/applications`,
    }).reply(
      200,
      toApplicationsApiList([
        {
          appHost: studioHost,
          createdAt: '2024-01-01T00:00:00Z',
          id: 'studio-app-id',
          projectId,
          title: 'Existing Studio',
          type: 'studio',
          updatedAt: '2024-01-01T00:00:00Z',
          urlType: 'internal',
        },
      ]),
    )

    await testCommand(DeployCommand, ['--dry-run'], {
      config: {root: cwd},
      mocks: {cliConfig: {api: {projectId}, studioHost}},
    })

    expect(mockBuildStudio).toHaveBeenCalledWith(
      expect.objectContaining({flags: expect.objectContaining({yes: true})}),
    )
  })

  test('should create new studio hostname when studioHost is provided but does not exist', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        slug: 'new-studio-host',
        type: 'studio',
      },
      uri: `/projects/test-project-id/applications`,
    }).reply(404, {
      message: 'Not found',
    })

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'studio',
      },
      uri: `/projects/test-project-id/user-applications`,
    }).reply(200, {
      appHost: 'new-studio-host',
      createdAt: '2024-01-01T00:00:00Z',
      id: 'new-studio-app-id',
      projectId: 'test-project-id',
      title: 'New Studio',
      type: 'studio',
      updatedAt: '2024-01-01T00:00:00Z',
      urlType: 'internal',
    })

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'studio',
      },
      uri: `/projects/test-project-id/user-applications/new-studio-app-id/deployments`,
    }).reply(
      201,
      {id: 'deployment-id', location: 'https://new-studio-host.sanity.studio'},
      {location: 'https://new-studio-host.sanity.studio'},
    )

    const {error, stdout} = await testCommand(DeployCommand, [], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          api: {
            projectId: 'test-project-id',
          },
          studioHost: 'new-studio-host',
        },
      },
    })

    if (error) throw error
    expect(stdout).toContain('Success! Studio deployed')
    expect(stdout).toContain('Your project has not been assigned a studio hostname')
    expect(stdout).toContain('Creating https://new-studio-host.sanity.studio')
  })

  test('should handle studio hostname creation failure when name is taken', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const projectId = 'test-project-id'
    const studioHost = 'taken-studio-host'

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        slug: studioHost,
        type: 'studio',
      },
      uri: `/projects/${projectId}/applications`,
    }).reply(404, {
      message: 'Not found',
    })

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'studio',
      },
      uri: `/projects/${projectId}/user-applications`,
    }).reply(409, {
      message: 'Studio hostname already taken',
      statusCode: 409,
    })

    const {error} = await testCommand(DeployCommand, [], {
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

    expect(error?.message).toContain('Studio hostname already taken')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('should allow selecting from existing studio hostnames', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const projectId = 'test-project-id'

    const studioOneId = 'studio-one-id'
    const studioTwoId = 'studio-two-id'
    const deploymentId = 'deployment-id'

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio', legacy: 'only', limit: 'none', type: 'studio'},
      uri: `/projects/${projectId}/applications`,
    }).reply(
      200,
      toApplicationsApiList([
        {
          appHost: 'studio-one',
          createdAt: '2024-01-01T00:00:00Z',
          id: studioOneId,
          projectId,
          title: 'Studio One',
          type: 'studio',
          updatedAt: '2024-01-01T00:00:00Z',
          urlType: 'internal',
        },
        {
          appHost: 'studio-two',
          createdAt: '2024-01-01T00:00:00Z',
          id: studioTwoId,
          projectId,
          title: 'Studio Two',
          type: 'studio',
          updatedAt: '2024-01-01T00:00:00Z',
          urlType: 'internal',
        },
      ]),
    )

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'studio',
      },
      uri: `/projects/${projectId}/user-applications/${studioTwoId}/deployments`,
    }).reply(
      201,
      {id: deploymentId, location: 'https://studio-two.sanity.studio'},
      {location: 'https://studio-two.sanity.studio'},
    )

    mockSelect.mockResolvedValue('studio-two')

    const {error, stdout} = await testCommand(DeployCommand, [], {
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
    expect(stdout).toContain('Success! Studio deployed to https://studio-two.sanity.studio')
    expect(mockSelect).toHaveBeenCalledWith({
      choices: [
        {name: 'Create new studio hostname', value: 'NEW_STUDIO'},
        expect.any(Object), // Separator
        {name: 'Studio One', value: 'studio-one'},
        {name: 'Studio Two', value: 'studio-two'},
      ],
      message: 'Select existing studio hostname, or create a new one',
    })
  })

  test('should allow creating new studio hostname from selection menu', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const projectId = 'test-project-id'
    const existingStudioId = 'existing-studio-id'
    const newStudioFromMenuId = 'new-studio-from-menu-id'
    const deploymentId = 'deployment-id'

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
            appHost: 'existing-studio',
            createdAt: '2024-01-01T00:00:00Z',
            id: existingStudioId,
            projectId,
            title: 'Existing Studio',
            type: 'studio',
            updatedAt: '2024-01-01T00:00:00Z',
            urlType: 'internal',
          },
        ]),
      )

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'studio',
      },
      uri: `/projects/${projectId}/user-applications`,
    }).reply(200, {
      appHost: 'new-studio-from-menu',
      createdAt: '2024-01-01T00:00:00Z',
      id: newStudioFromMenuId,
      projectId,
      title: 'New Studio From Menu',
      type: 'studio',
      updatedAt: '2024-01-01T00:00:00Z',
      urlType: 'internal',
    })

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'studio',
      },
      uri: `/projects/${projectId}/user-applications/${newStudioFromMenuId}/deployments`,
    }).reply(
      201,
      {id: deploymentId, location: 'https://new-studio-from-menu.sanity.studio'},
      {location: 'https://new-studio-from-menu.sanity.studio'},
    )

    mockSelect.mockResolvedValue('NEW_STUDIO')
    mockInput.mockImplementation(({validate}) => {
      const promise = (async () => {
        if (validate) {
          await validate('new-studio-from-menu')
        }
        return 'new-studio-from-menu'
      })() as Promise<string> & {cancel: () => void}

      promise.cancel = () => {}
      return promise
    })

    const {error, stdout} = await testCommand(DeployCommand, [], {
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
    expect(stdout).toContain('Success! Studio deployed')
    expect(mockInput).toHaveBeenCalledWith({
      message: 'Studio hostname (<value>.sanity.studio):',
      validate: expect.any(Function),
    })
  })

  test('should handle input validation with retry for studio hostname creation', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const projectId = 'test-project-id'
    const validStudioId = 'valid-studio-id'
    const deploymentId = 'deployment-id'

    mockInput.mockImplementation(({validate}) => {
      const promise = (async () => {
        if (validate) {
          // First attempt with a name that will be taken (triggers 409)
          const result = await validate('taken-name')
          if (result !== true) {
            // Name was taken, try again with a valid name (triggers 200)
            await validate('valid-name')
          }
        }
        return 'valid-name'
      })() as Promise<string> & {cancel: () => void}

      promise.cancel = () => {}
      return promise
    })

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio', legacy: 'only', limit: 'none', type: 'studio'},
      uri: `/projects/${projectId}/applications`,
    }).reply(200, toApplicationsApiList([]))

    // First API call fails (hostname taken)
    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'studio',
      },
      uri: `/projects/${projectId}/user-applications`,
    })
      .once()
      .reply(409, {
        message: 'Studio hostname already taken',
        statusCode: 409,
      })

    // Second API call succeeds
    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'studio',
      },
      uri: `/projects/${projectId}/user-applications`,
    })
      .once()
      .reply(200, {
        appHost: 'valid-name',
        createdAt: '2024-01-01T00:00:00Z',
        id: validStudioId,
        projectId,
        title: 'Valid Studio',
        type: 'studio',
        updatedAt: '2024-01-01T00:00:00Z',
        urlType: 'internal',
      })

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'studio',
      },
      uri: `/projects/${projectId}/user-applications/${validStudioId}/deployments`,
    }).reply(
      201,
      {id: deploymentId, location: 'https://valid-name.sanity.studio'},
      {location: 'https://valid-name.sanity.studio'},
    )

    const {error, stdout} = await testCommand(DeployCommand, [], {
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
    expect(stdout).toContain('Success! Studio deployed')
  })

  test('should handle input validation fails with unknown error', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const projectId = 'test-project-id'

    mockInput.mockImplementation(({validate}) => {
      const promise = (async () => {
        if (validate) {
          // First attempt with a name that will be taken (triggers 409)
          const result = await validate('taken-name')
          if (result !== true) {
            // Name was taken, try again with a valid name (triggers 200)
            await validate('valid-name')
          }
        }
        return 'valid-name'
      })() as Promise<string> & {cancel: () => void}

      promise.cancel = () => {}
      return promise
    })

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio', legacy: 'only', limit: 'none', type: 'studio'},
      uri: `/projects/${projectId}/applications`,
    }).reply(200, toApplicationsApiList([]))

    // First API call fails (hostname taken)
    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'studio',
      },
      uri: `/projects/${projectId}/user-applications`,
    })
      .once()
      .reply(500, {
        message: 'Internal server error',
        statusCode: 500,
      })

    const {error} = await testCommand(DeployCommand, [], {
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

    expect(error?.message).toContain('Error creating studio hostname')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('should throw error when no projectId is configured', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const {error} = await testCommand(DeployCommand, [], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          api: {},
          studioHost: 'some-studio',
        },
      },
    })

    expect(error?.message).toContain(
      'sanity.cli.ts does not contain a project identifier ("api.projectId"), which is required for the Sanity CLI to communicate with the Sanity API',
    )
    expect(error?.oclif?.exit).toBe(1)
  })

  test('should log a warning if the deprecated auto-updates flag is used', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const projectId = 'test-project-id'
    const studioHost = 'test-studio'
    const studioAppId = 'studio-app-id'
    const deploymentId = 'deployment-id'

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        slug: studioHost,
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
          title: 'Test Studio',
          type: 'studio',
          updatedAt: '2024-01-01T00:00:00Z',
          urlType: 'internal',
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
    }).reply(
      201,
      {id: deploymentId, location: `https://${studioHost}.sanity.studio`},
      {location: `https://${studioHost}.sanity.studio`},
    )

    const {error, stderr} = await testCommand(DeployCommand, ['--auto-updates'], {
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
    expect(stderr).toContain('Warning: The --auto-updates flag is deprecated')
  })

  test('should throw an error when both the current and deprecated autoUpdates config are used', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const {error} = await testCommand(DeployCommand, [], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          autoUpdates: true,
          deployment: {
            autoUpdates: true,
          },
        },
      },
    })

    expect(error?.message).toContain(
      'Found both `autoUpdates` (deprecated) and `deployment.autoUpdates` in sanity.cli.',
    )
    expect(error?.oclif?.exit).toBe(1)
  })

  test('should handle general API errors when finding user application', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const projectId = 'test-project-id'
    const studioHost = 'existing-studio'

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        slug: studioHost,
        type: 'studio',
      },
      uri: `/projects/${projectId}/applications`,
    }).reply(500, {
      error: 'Internal server error',
    })

    const {error} = await testCommand(DeployCommand, [], {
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

    expect(error?.message).toContain('Failed to resolve deploy target')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('explains when the applications endpoint is unavailable for studio', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const projectId = 'test-project-id'
    const studioHost = 'existing-studio'

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        slug: studioHost,
        type: 'studio',
      },
      uri: `/projects/${projectId}/applications`,
    }).reply(504, '<html><body><h1>504 Gateway Time-out</h1></body></html>', {
      'Content-Type': 'text/html',
    })

    const {error} = await testCommand(DeployCommand, [], {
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

    expect(error?.message).toContain(
      'Failed to resolve deploy target: Sanity’s deployment service is unavailable (HTTP 504)',
    )
    expect(error?.message).not.toContain('<html>')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('should handle deployment API errors for studio', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const projectId = 'test-project-id'
    const studioHost = 'existing-studio'
    const studioAppId = 'studio-app-id'

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        slug: studioHost,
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
          title: 'Existing Studio',
          type: 'studio',
          updatedAt: '2024-01-01T00:00:00Z',
          urlType: 'internal',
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
    }).reply(500, {
      error: 'Internal server error',
    })

    const {error} = await testCommand(DeployCommand, [], {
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

    expect(error?.message).toContain('Error deploying studio')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('should handle fatal errors during studio hostname creation', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const projectId = 'test-project-id'
    const studioHost = 'new-studio-host'

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        slug: studioHost,
        type: 'studio',
      },
      uri: `/projects/${projectId}/applications`,
    }).reply(404, {
      message: 'Not found',
    })

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'studio',
      },
      uri: `/projects/${projectId}/user-applications`,
    }).reply(500, {
      message: 'Internal server error',
      statusCode: 500,
    })

    const {error} = await testCommand(DeployCommand, [], {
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

    expect(error?.message).toContain('Error creating studio hostname')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('explains when the service is unavailable during studio hostname creation', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const projectId = 'test-project-id'
    const studioHost = 'new-studio-host'

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        slug: studioHost,
        type: 'studio',
      },
      uri: `/projects/${projectId}/applications`,
    }).reply(404, {
      message: 'Not found',
    })

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'studio',
      },
      uri: `/projects/${projectId}/user-applications`,
    }).reply(503, {error: 'Service Unavailable', statusCode: 503})

    const {error} = await testCommand(DeployCommand, [], {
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

    expect(error?.message).toContain(
      'Error creating studio hostname: Sanity’s deployment service is unavailable (HTTP 503)',
    )
    expect(error?.oclif?.exit).toBe(1)
  })

  test('should handle no existing studio applications scenario', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const projectId = 'test-project-id'
    const newStudioId = 'new-studio-id'
    const deploymentId = 'deployment-id'

    mockInput.mockImplementation(({validate}) => {
      const promise = (async () => {
        if (validate) {
          await validate('new-studio-name')
        }
        return 'new-studio-name'
      })() as Promise<string> & {cancel: () => void}

      promise.cancel = () => {}
      return promise
    })

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio', legacy: 'only', limit: 'none', type: 'studio'},
      uri: `/projects/${projectId}/applications`,
    }).reply(200, toApplicationsApiList([]))

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'studio',
      },
      uri: `/projects/${projectId}/user-applications`,
    }).reply(200, {
      appHost: 'new-studio-name',
      createdAt: '2024-01-01T00:00:00Z',
      id: newStudioId,
      projectId,
      title: 'New Studio',
      type: 'studio',
      updatedAt: '2024-01-01T00:00:00Z',
      urlType: 'internal',
    })

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'studio',
      },
      uri: `/projects/${projectId}/user-applications/${newStudioId}/deployments`,
    }).reply(
      201,
      {id: deploymentId, location: `https://new-studio-name.sanity.studio`},
      {location: `https://new-studio-name.sanity.studio`},
    )

    const {error, stdout} = await testCommand(DeployCommand, [], {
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
    expect(stdout).toContain('Success! Studio deployed')
    expect(mockInput).toHaveBeenCalledWith({
      message: 'Studio hostname (<value>.sanity.studio):',
      validate: expect.any(Function),
    })
  })

  test('should skip build when --no-build flag is used for studio', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const projectId = 'test-project-id'
    const studioHost = 'existing-studio'
    const studioAppId = 'studio-app-id'
    const deploymentId = 'deployment-id'

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        slug: studioHost,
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
          title: 'Existing Studio',
          type: 'studio',
          updatedAt: '2024-01-01T00:00:00Z',
          urlType: 'internal',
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
    }).reply(
      201,
      {id: deploymentId, location: `https://${studioHost}.sanity.studio`},
      {location: `https://${studioHost}.sanity.studio`},
    )

    const {error, stdout} = await testCommand(DeployCommand, ['--no-build'], {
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
    expect(stdout).toContain('Success! Studio deployed')
    expect(mockBuildStudio).not.toHaveBeenCalled()
  })

  test('should deploy studio using deployment.appId', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const projectId = 'test-project-id'
    const studioAppId = 'studio-app-id'
    const appHost = 'my-studio'
    const deploymentId = 'deployment-id'

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: `/projects/${projectId}/applications/${studioAppId}`,
    }).reply(
      200,
      toApplicationsApiApplication({
        appHost,
        createdAt: '2024-01-01T00:00:00Z',
        id: studioAppId,
        projectId,
        title: 'My Studio',
        type: 'studio',
        updatedAt: '2024-01-01T00:00:00Z',
        urlType: 'internal',
      }),
    )

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'studio',
      },
      uri: `/projects/${projectId}/user-applications/${studioAppId}/deployments`,
    }).reply(
      201,
      {id: deploymentId, location: `https://${appHost}.sanity.studio`},
      {location: `https://${appHost}.sanity.studio`},
    )

    const {error, stdout} = await testCommand(DeployCommand, [], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          api: {
            projectId,
          },
          deployment: {
            appId: studioAppId,
          },
        },
      },
    })

    if (error) throw error
    expect(stdout).toContain(`Success! Studio deployed to https://${appHost}.sanity.studio`)
  })

  test('should prioritize deployment.appId over studioHost when both are configured', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const projectId = 'test-project-id'
    const studioAppId = 'studio-app-id'
    const studioHost = 'my-studio-host'
    const deploymentId = 'deployment-id'

    // Should call by appId, NOT by appHost
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: `/projects/${projectId}/applications/${studioAppId}`,
    }).reply(
      200,
      toApplicationsApiApplication({
        appHost: studioHost,
        createdAt: '2024-01-01T00:00:00Z',
        id: studioAppId,
        projectId,
        title: 'My Studio',
        type: 'studio',
        updatedAt: '2024-01-01T00:00:00Z',
        urlType: 'internal',
      }),
    )

    mockApi({
      apiVersion: USER_APPLICATIONS_API_VERSION,
      method: 'post',
      query: {
        appType: 'studio',
      },
      uri: `/projects/${projectId}/user-applications/${studioAppId}/deployments`,
    }).reply(
      201,
      {id: deploymentId, location: `https://${studioHost}.sanity.studio`},
      {location: `https://${studioHost}.sanity.studio`},
    )

    const {error, stdout} = await testCommand(DeployCommand, [], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          api: {
            projectId,
          },
          deployment: {
            appId: studioAppId,
          },
          studioHost,
        },
      },
    })

    if (error) throw error
    expect(stdout).toContain(`Success! Studio deployed to https://${studioHost}.sanity.studio`)
  })

  test('should handle error when deployment.appId does not exist for the org', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const projectId = 'test-project-id'
    const studioAppId = 'non-existent-app-id'

    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: `/projects/${projectId}/applications/${studioAppId}`,
    }).reply(404, {
      message: 'Application not found',
    })

    const {error} = await testCommand(DeployCommand, [], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          api: {
            projectId,
          },
          deployment: {
            appId: studioAppId,
          },
        },
      },
    })

    expect(error?.message).toContain(`Cannot find app with app ID ${studioAppId}`)
    expect(error?.message).toContain('Check `studioHost` and `deployment.appId` in sanity.cli.ts')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('should not fall back to studioHost when deployment.appId is configured but does not exist', async () => {
    const cwd = await testFixture('basic-studio')
    process.cwd = () => cwd

    const projectId = 'test-project-id'
    const studioAppId = 'non-existent-app-id'
    const studioHost = 'valid-studio-host'

    // appId lookup fails
    mockApi({
      apiVersion: APPLICATIONS_API_VERSION,
      query: {include: 'config.studio'},
      uri: `/projects/${projectId}/applications/${studioAppId}`,
    }).reply(404, {
      message: 'Application not found',
    })

    // Should NOT make a call to studioHost - if it does, this mock will remain unused
    // and cause the test to fail due to pending mocks check

    const {error} = await testCommand(DeployCommand, [], {
      config: {root: cwd},
      mocks: {
        cliConfig: {
          api: {
            projectId,
          },
          deployment: {
            appId: studioAppId,
          },
          studioHost, // This should NOT be used as fallback
        },
      },
    })

    expect(error?.message).toContain(`Cannot find app with app ID ${studioAppId}`)
    expect(error?.message).toContain('Check `studioHost` and `deployment.appId` in sanity.cli.ts')
    expect(error?.oclif?.exit).toBe(1)
  })

  describe('--url flag', () => {
    test('should use --url flag as studio hostname', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      const projectId = 'test-project-id'
      const studioHost = 'my-studio'
      const studioAppId = 'studio-app-id'
      const deploymentId = 'deployment-id'

      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {
          include: 'config.studio',
          legacy: 'only',
          limit: 'none',
          slug: studioHost,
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
            title: 'My Studio',
            type: 'studio',
            updatedAt: '2024-01-01T00:00:00Z',
            urlType: 'internal',
          },
        ]),
      )

      mockApi({
        apiVersion: USER_APPLICATIONS_API_VERSION,
        method: 'post',
        query: {appType: 'studio'},
        uri: `/projects/${projectId}/user-applications/${studioAppId}/deployments`,
      }).reply(
        201,
        {id: deploymentId, location: `https://${studioHost}.sanity.studio`},
        {location: `https://${studioHost}.sanity.studio`},
      )

      const {error, stdout} = await testCommand(DeployCommand, ['--url', studioHost], {
        config: {root: cwd},
        mocks: {
          cliConfig: {
            api: {projectId},
          },
        },
      })

      if (error) throw error
      expect(stdout).toContain('Success! Studio deployed')
      expect(mockInput).not.toHaveBeenCalled()
      expect(mockSelect).not.toHaveBeenCalled()
    })

    test('should strip .sanity.studio suffix from --url flag', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      const projectId = 'test-project-id'
      const studioHost = 'my-studio'
      const studioAppId = 'studio-app-id'
      const deploymentId = 'deployment-id'

      // The stripped hostname should be used for lookup
      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {
          include: 'config.studio',
          legacy: 'only',
          limit: 'none',
          slug: studioHost,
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
            title: 'My Studio',
            type: 'studio',
            updatedAt: '2024-01-01T00:00:00Z',
            urlType: 'internal',
          },
        ]),
      )

      mockApi({
        apiVersion: USER_APPLICATIONS_API_VERSION,
        method: 'post',
        query: {appType: 'studio'},
        uri: `/projects/${projectId}/user-applications/${studioAppId}/deployments`,
      }).reply(
        201,
        {id: deploymentId, location: `https://${studioHost}.sanity.studio`},
        {location: `https://${studioHost}.sanity.studio`},
      )

      const {error, stdout} = await testCommand(
        DeployCommand,
        ['--url', 'my-studio.sanity.studio'],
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
      expect(stdout).toContain('Success! Studio deployed')
    })

    test('should strip .sanity.studio/ suffix with trailing slash from --url flag', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      const projectId = 'test-project-id'
      const studioHost = 'my-studio'
      const studioAppId = 'studio-app-id'
      const deploymentId = 'deployment-id'

      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {
          include: 'config.studio',
          legacy: 'only',
          limit: 'none',
          slug: studioHost,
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
            title: 'My Studio',
            type: 'studio',
            updatedAt: '2024-01-01T00:00:00Z',
            urlType: 'internal',
          },
        ]),
      )

      mockApi({
        apiVersion: USER_APPLICATIONS_API_VERSION,
        method: 'post',
        query: {appType: 'studio'},
        uri: `/projects/${projectId}/user-applications/${studioAppId}/deployments`,
      }).reply(
        201,
        {id: deploymentId, location: `https://${studioHost}.sanity.studio`},
        {location: `https://${studioHost}.sanity.studio`},
      )

      const {error, stdout} = await testCommand(
        DeployCommand,
        ['--url', 'my-studio.sanity.studio/'],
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
      expect(stdout).toContain('Success! Studio deployed')
    })

    test('should strip https:// prefix and .sanity.studio suffix from --url flag', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      const projectId = 'test-project-id'
      const studioHost = 'my-studio'
      const studioAppId = 'studio-app-id'
      const deploymentId = 'deployment-id'

      // The stripped hostname should be used for lookup
      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {
          include: 'config.studio',
          legacy: 'only',
          limit: 'none',
          slug: studioHost,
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
            title: 'My Studio',
            type: 'studio',
            updatedAt: '2024-01-01T00:00:00Z',
            urlType: 'internal',
          },
        ]),
      )

      mockApi({
        apiVersion: USER_APPLICATIONS_API_VERSION,
        method: 'post',
        query: {appType: 'studio'},
        uri: `/projects/${projectId}/user-applications/${studioAppId}/deployments`,
      }).reply(
        201,
        {id: deploymentId, location: `https://${studioHost}.sanity.studio`},
        {location: `https://${studioHost}.sanity.studio`},
      )

      const {error, stdout} = await testCommand(
        DeployCommand,
        ['--url', 'https://my-studio.sanity.studio'],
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
      expect(stdout).toContain('Success! Studio deployed')
    })

    test('should --url flag take precedence over studioHost config', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      const projectId = 'test-project-id'
      const studioHost = 'url-studio'
      const studioAppId = 'studio-app-id'
      const deploymentId = 'deployment-id'

      // The --url value should be used for lookup, not the studioHost config
      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {
          include: 'config.studio',
          legacy: 'only',
          limit: 'none',
          slug: studioHost,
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
            title: 'URL Studio',
            type: 'studio',
            updatedAt: '2024-01-01T00:00:00Z',
            urlType: 'internal',
          },
        ]),
      )

      mockApi({
        apiVersion: USER_APPLICATIONS_API_VERSION,
        method: 'post',
        query: {appType: 'studio'},
        uri: `/projects/${projectId}/user-applications/${studioAppId}/deployments`,
      }).reply(
        201,
        {id: deploymentId, location: `https://${studioHost}.sanity.studio`},
        {location: `https://${studioHost}.sanity.studio`},
      )

      const {error, stdout} = await testCommand(DeployCommand, ['--url', studioHost], {
        config: {root: cwd},
        mocks: {
          cliConfig: {
            api: {projectId},
            studioHost: 'config-studio',
          },
        },
      })

      if (error) throw error
      expect(stdout).toContain('Success! Studio deployed')
    })

    test('should reject --url that looks like a non-sanity.studio URL', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      const projectId = 'test-project-id'

      const {error} = await testCommand(
        DeployCommand,
        ['--url', 'https://my-studio.other-domain.com'],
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
      expect(error?.message).toContain('does not look like a sanity.studio hostname')
      expect(error?.message).toContain('--external')
      expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    })

    test('should reject --url with invalid hostname characters', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      const projectId = 'test-project-id'

      const {error} = await testCommand(DeployCommand, ['--url', 'my studio!'], {
        config: {root: cwd},
        mocks: {
          cliConfig: {
            api: {projectId},
          },
        },
      })

      expect(error).toBeInstanceOf(Error)
      expect(error?.message).toContain('Invalid studio hostname')
      expect(error?.message).toContain('letters, numbers, and hyphens')
      expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    })

    test('should reject --url with trailing hyphen', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      const projectId = 'test-project-id'

      const {error} = await testCommand(DeployCommand, ['--url', 'my-studio-'], {
        config: {root: cwd},
        mocks: {
          cliConfig: {
            api: {projectId},
          },
        },
      })

      expect(error).toBeInstanceOf(Error)
      expect(error?.message).toContain('Invalid studio hostname')
      expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    })
  })

  describe('unattended mode', () => {
    test('should error when --yes used without --url and no studioHost (no studios)', async () => {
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

      const {error} = await testCommand(DeployCommand, ['--yes'], {
        config: {root: cwd},
        mocks: {
          cliConfig: {
            api: {projectId},
          },
        },
      })

      expect(error).toBeInstanceOf(Error)
      expect(error?.message).toContain('No studio hostname configured')
      expect(error?.message).toContain(
        'Set `studioHost` in sanity.cli.ts, or pass a hostname with --url',
      )
      expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    })

    test('should error when --yes used with multiple studios and no appId', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      const projectId = 'test-project-id'

      // Return multiple internal apps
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
              appHost: 'studio-one',
              createdAt: '2024-01-01T00:00:00Z',
              id: 'app-1',
              projectId,
              title: 'Studio One',
              type: 'studio',
              updatedAt: '2024-01-01T00:00:00Z',
              urlType: 'internal',
            },
            {
              appHost: 'studio-two',
              createdAt: '2024-01-01T00:00:00Z',
              id: 'app-2',
              projectId,
              title: 'Studio Two',
              type: 'studio',
              updatedAt: '2024-01-01T00:00:00Z',
              urlType: 'internal',
            },
          ]),
        )

      const {error} = await testCommand(DeployCommand, ['--yes'], {
        config: {root: cwd},
        mocks: {
          cliConfig: {
            api: {projectId},
          },
        },
      })

      expect(error).toBeInstanceOf(Error)
      expect(error?.message).toContain('No studio hostname configured')
      expect(error?.message).toContain(
        'Set `studioHost` in sanity.cli.ts, or pass a hostname with --url',
      )
      expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
      expect(mockSelect).not.toHaveBeenCalled()
    })

    test('should succeed with --yes and --url when no studioHost configured', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      const projectId = 'test-project-id'
      const studioHost = 'my-studio'
      const studioAppId = 'studio-app-id'
      const deploymentId = 'deployment-id'

      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {
          include: 'config.studio',
          legacy: 'only',
          limit: 'none',
          slug: studioHost,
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
            title: 'My Studio',
            type: 'studio',
            updatedAt: '2024-01-01T00:00:00Z',
            urlType: 'internal',
          },
        ]),
      )

      mockApi({
        apiVersion: USER_APPLICATIONS_API_VERSION,
        method: 'post',
        query: {appType: 'studio'},
        uri: `/projects/${projectId}/user-applications/${studioAppId}/deployments`,
      }).reply(
        201,
        {id: deploymentId, location: `https://${studioHost}.sanity.studio`},
        {location: `https://${studioHost}.sanity.studio`},
      )

      const {error, stdout} = await testCommand(DeployCommand, ['--yes', '--url', studioHost], {
        config: {root: cwd},
        mocks: {
          cliConfig: {
            api: {projectId},
          },
        },
      })

      if (error) throw error
      expect(stdout).toContain('Success! Studio deployed')
      expect(mockInput).not.toHaveBeenCalled()
      expect(mockSelect).not.toHaveBeenCalled()
    })
  })

  describe('schema and manifest deployment', () => {
    test('should handle worker error with SchemaExtractionError', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      const projectId = 'test-project-id'
      const studioHost = 'existing-studio'
      const studioAppId = 'studio-app-id'

      mockStudioWorkerTask.mockResolvedValue({
        error: 'Schema validation failed',
        type: 'error',
        validation: [
          {
            path: [{kind: 'type', name: 'post', type: 'document'}],
            problems: [{message: 'Missing title', severity: 'error'}],
          },
        ],
      })

      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {
          include: 'config.studio',
          legacy: 'only',
          limit: 'none',
          slug: studioHost,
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
            title: 'Existing Studio',
            type: 'studio',
            updatedAt: '2024-01-01T00:00:00Z',
            urlType: 'internal',
          },
        ]),
      )

      const {error} = await testCommand(DeployCommand, [], {
        config: {root: cwd},
        mocks: {
          cliConfig: {
            api: {projectId},
            studioHost,
          },
        },
      })

      expect(error?.message).toContain('Missing title')
      expect(error?.oclif?.exit).toBe(1)
    })

    test('should show the worker error when SchemaExtractionError has no validation details', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      const projectId = 'test-project-id'
      const studioHost = 'existing-studio'
      const studioAppId = 'studio-app-id'

      mockStudioWorkerTask.mockResolvedValue({
        error: 'Workspace base paths must share the same first segment',
        type: 'error',
      })

      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {
          include: 'config.studio',
          legacy: 'only',
          limit: 'none',
          slug: studioHost,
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
            title: 'Existing Studio',
            type: 'studio',
            updatedAt: '2024-01-01T00:00:00Z',
            urlType: 'internal',
          },
        ]),
      )

      const {error} = await testCommand(DeployCommand, [], {
        config: {root: cwd},
        mocks: {
          cliConfig: {
            api: {projectId},
            studioHost,
          },
        },
      })

      expect(error?.message).toContain('Workspace base paths must share the same first segment')
      expect(error?.oclif?.exit).toBe(1)
    })

    test('should handle worker generic error', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      const projectId = 'test-project-id'
      const studioHost = 'existing-studio'
      const studioAppId = 'studio-app-id'

      mockStudioWorkerTask.mockRejectedValue(new Error('worker crashed'))

      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {
          include: 'config.studio',
          legacy: 'only',
          limit: 'none',
          slug: studioHost,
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
            title: 'Existing Studio',
            type: 'studio',
            updatedAt: '2024-01-01T00:00:00Z',
            urlType: 'internal',
          },
        ]),
      )

      const {error} = await testCommand(DeployCommand, [], {
        config: {root: cwd},
        mocks: {
          cliConfig: {
            api: {projectId},
            studioHost,
          },
        },
      })

      expect(error?.message).toContain('Error deploying studio schemas and manifests')
      expect(error?.oclif?.exit).toBe(1)
    })

    test('should handle null studioManifest from worker', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      const projectId = 'test-project-id'
      const studioHost = 'existing-studio'
      const studioAppId = 'studio-app-id'

      mockStudioWorkerTask.mockResolvedValue({
        studioManifest: null,
        type: 'success',
      })

      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {
          include: 'config.studio',
          legacy: 'only',
          limit: 'none',
          slug: studioHost,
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
            title: 'Existing Studio',
            type: 'studio',
            updatedAt: '2024-01-01T00:00:00Z',
            urlType: 'internal',
          },
        ]),
      )

      const {error} = await testCommand(DeployCommand, [], {
        config: {root: cwd},
        mocks: {
          cliConfig: {
            api: {projectId},
            studioHost,
          },
        },
      })

      expect(error?.message).toContain('Failed to generate studio manifest')
      expect(error?.oclif?.exit).toBe(1)
    })

    test('should pass --schema-required flag to worker', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      const projectId = 'test-project-id'
      const studioHost = 'existing-studio'
      const studioAppId = 'studio-app-id'
      const deploymentId = 'deployment-id'

      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {
          include: 'config.studio',
          legacy: 'only',
          limit: 'none',
          slug: studioHost,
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
            title: 'Existing Studio',
            type: 'studio',
            updatedAt: '2024-01-01T00:00:00Z',
            urlType: 'internal',
          },
        ]),
      )

      mockApi({
        apiVersion: USER_APPLICATIONS_API_VERSION,
        method: 'post',
        query: {appType: 'studio'},
        uri: `/projects/${projectId}/user-applications/${studioAppId}/deployments`,
      }).reply(
        201,
        {id: deploymentId, location: `https://${studioHost}.sanity.studio`},
        {location: `https://${studioHost}.sanity.studio`},
      )

      const {error} = await testCommand(DeployCommand, ['--schema-required'], {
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
            schemaRequired: true,
          }),
        }),
      )
    })

    test('should pass --verbose flag to worker', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      const projectId = 'test-project-id'
      const studioHost = 'existing-studio'
      const studioAppId = 'studio-app-id'
      const deploymentId = 'deployment-id'

      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {
          include: 'config.studio',
          legacy: 'only',
          limit: 'none',
          slug: studioHost,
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
            title: 'Existing Studio',
            type: 'studio',
            updatedAt: '2024-01-01T00:00:00Z',
            urlType: 'internal',
          },
        ]),
      )

      mockApi({
        apiVersion: USER_APPLICATIONS_API_VERSION,
        method: 'post',
        query: {appType: 'studio'},
        uri: `/projects/${projectId}/user-applications/${studioAppId}/deployments`,
      }).reply(
        201,
        {id: deploymentId, location: `https://${studioHost}.sanity.studio`},
        {location: `https://${studioHost}.sanity.studio`},
      )

      const {error} = await testCommand(DeployCommand, ['--verbose'], {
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
            verbose: true,
          }),
        }),
      )
    })

    test('should call build and checkDir for internal deploy', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      const projectId = 'test-project-id'
      const studioHost = 'existing-studio'
      const studioAppId = 'studio-app-id'
      const deploymentId = 'deployment-id'

      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {
          include: 'config.studio',
          legacy: 'only',
          limit: 'none',
          slug: studioHost,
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
            title: 'Existing Studio',
            type: 'studio',
            updatedAt: '2024-01-01T00:00:00Z',
            urlType: 'internal',
          },
        ]),
      )

      mockApi({
        apiVersion: USER_APPLICATIONS_API_VERSION,
        method: 'post',
        query: {appType: 'studio'},
        uri: `/projects/${projectId}/user-applications/${studioAppId}/deployments`,
      }).reply(
        201,
        {id: deploymentId, location: `https://${studioHost}.sanity.studio`},
        {location: `https://${studioHost}.sanity.studio`},
      )

      const {error} = await testCommand(DeployCommand, [], {
        config: {root: cwd},
        mocks: {
          cliConfig: {
            api: {projectId},
            studioHost,
          },
        },
      })

      if (error) throw error
      expect(mockBuildStudio).toHaveBeenCalled()
      expect(mockCheckDir).toHaveBeenCalled()
    })

    test('should use telemetry tracing for schema deployment', async () => {
      const cwd = await testFixture('basic-studio')
      process.cwd = () => cwd

      const projectId = 'test-project-id'
      const studioHost = 'existing-studio'
      const studioAppId = 'studio-app-id'
      const deploymentId = 'deployment-id'

      const mockTrace = {
        complete: vi.fn(),
        error: vi.fn(),
        start: vi.fn(),
      }
      mockGetCliTelemetry.mockReturnValue({
        trace: vi.fn().mockReturnValue(mockTrace),
      } as never)

      mockApi({
        apiVersion: APPLICATIONS_API_VERSION,
        query: {
          include: 'config.studio',
          legacy: 'only',
          limit: 'none',
          slug: studioHost,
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
            title: 'Existing Studio',
            type: 'studio',
            updatedAt: '2024-01-01T00:00:00Z',
            urlType: 'internal',
          },
        ]),
      )

      mockApi({
        apiVersion: USER_APPLICATIONS_API_VERSION,
        method: 'post',
        query: {appType: 'studio'},
        uri: `/projects/${projectId}/user-applications/${studioAppId}/deployments`,
      }).reply(
        201,
        {id: deploymentId, location: `https://${studioHost}.sanity.studio`},
        {location: `https://${studioHost}.sanity.studio`},
      )

      const {error} = await testCommand(DeployCommand, [], {
        config: {root: cwd},
        mocks: {
          cliConfig: {
            api: {projectId},
            studioHost,
          },
        },
      })

      if (error) throw error
      expect(mockTrace.start).toHaveBeenCalled()
      expect(mockTrace.complete).toHaveBeenCalled()
    })
  })
})
