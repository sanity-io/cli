import {exitCodes} from '@sanity/cli-core/ExitCodes'
import {Separator} from '@sanity/cli-core/ux'
import {createTestClient, mockApi, testCommand} from '@sanity/cli-test'
import {cleanAll, pendingMocks} from 'nock'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {bootstrapTemplate} from '../../../actions/init/bootstrapTemplate.js'
import {PROJECT_FEATURES_API_VERSION} from '../../../services/getProjectFeatures.js'
import {
  ORGANIZATION_PERMISSIONS_API_VERSION,
  ORGANIZATIONS_API_VERSION,
} from '../../../services/organizations.js'
import {CREATE_PROJECT_API_VERSION, PROJECTS_API_VERSION} from '../../../services/projects.js'
import {InitCommand} from '../../init.js'

const mocks = vi.hoisted(() => ({
  confirm: vi.fn(),
  createDataset: vi.fn(),
  createProject: vi.fn(),
  input: vi.fn(),
  listDatasets: vi.fn(),
  listProjects: vi.fn(),
  search: vi.fn(),
  select: vi.fn(),
}))

vi.mock('../../../util/detectFramework.js', () => ({
  detectFrameworkRecord: vi.fn().mockResolvedValue(null),
}))

vi.mock('@sanity/cli-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sanity/cli-core')>()
  return {
    ...actual,
    getGlobalCliClient: vi.fn().mockImplementation(async (options) => {
      const client = createTestClient({
        apiVersion: options.apiVersion,
        token: 'test-token',
      })

      return {
        projects: {
          list: mocks.listProjects,
        },
        request: client.request,
        users: {
          getById: vi.fn().mockResolvedValue({
            email: 'test@example.com',
            id: 'user-123',
            name: 'Test User',
            provider: 'saml-123',
          }) as never,
        },
      }
    }),
    getProjectCliClient: vi.fn().mockImplementation(async (options) => {
      const client = createTestClient({
        apiVersion: options.apiVersion,
        token: 'test-token',
      })

      return {
        datasets: {
          create: mocks.createDataset,
          list: mocks.listDatasets,
        } as never,
        request: client.request,
      }
    }),
  }
})

vi.mock('@sanity/cli-core/ux', async () => {
  const actual = await vi.importActual('@sanity/cli-core/ux')

  return {
    ...actual,
    confirm: mocks.confirm,
    input: mocks.input,
    search: mocks.search,
    select: mocks.select,
  }
})

// Below mocks are to make sure rest of command resolves successfully after getting project details
vi.mock('../../../util/getProjectDefaults.js', () => ({
  getProjectDefaults: vi.fn().mockResolvedValue({
    author: undefined,
    description: '',
    gitRemote: undefined,
    license: 'UNLICENSED',
    projectName: 'test-project',
  }),
}))

vi.mock('../../../actions/mcp/setupMCP.js', () => ({
  setupMCP: vi.fn().mockResolvedValue({
    alreadyConfiguredEditors: [],
    configuredEditors: [],
    detectedEditors: [],
    error: undefined,
    skillsToInstall: [],
    skipped: false,
  }),
}))

vi.mock('../../../actions/mcp/detectAvailableEditors.js', () => ({
  detectAvailableEditors: vi.fn().mockResolvedValue([]),
}))

vi.mock('../../../actions/skills/setupSkills.js', () => ({
  setupSkills: vi.fn().mockResolvedValue({
    installedAgents: [],
    skipped: true,
  }),
}))

vi.mock('../../../actions/init/checkNextJsReactCompatibility.js', () => ({
  checkNextJsReactCompatibility: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('../../../actions/init/bootstrapTemplate.js', () => ({
  bootstrapTemplate: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('../../../actions/init/resolvePackageManager.js', () => ({
  resolvePackageManager: vi.fn().mockResolvedValue('npm'),
}))

vi.mock('../../../util/packageManager/installPackages.js', () => ({
  installDeclaredPackages: vi.fn().mockResolvedValue(undefined),
}))

const setupInitSuccessMocks = (projectId: string) => {
  mockApi({
    apiVersion: PROJECTS_API_VERSION,
    method: 'get',
    uri: `/projects/${projectId}`,
  }).reply(200, {
    id: 'test',
    metadata: {cliInitializedAt: ''},
  })
}

const defaultMocks = {
  projectRoot: {
    directory: '/test/work/dir',
    path: '/test/work/dir',
    type: 'studio' as const,
  },
  token: 'test-token',
}

describe('#init: get project details', () => {
  afterEach(() => {
    vi.clearAllMocks()
    const pending = pendingMocks()
    cleanAll()
    expect(pending, 'pending mocks').toEqual([])
  })

  test('prompts user for organization if provided template is app template', async () => {
    mockApi({
      apiVersion: ORGANIZATIONS_API_VERSION,
      uri: '/organizations',
    }).reply(200, [
      {
        id: 'org-123',
        name: 'Test Organization',
        slug: 'test-organization',
      },
    ])

    mocks.listProjects.mockResolvedValueOnce([])

    mocks.search.mockResolvedValueOnce('org-123') // organization
    mocks.select.mockResolvedValueOnce('__skip__') // promptForAppTemplateSetup — skip project config

    const {error} = await testCommand(
      InitCommand,
      [
        '--template=app-quickstart',
        '--output-path=./test-project',
        '--no-typescript',
        '--no-overwrite-files',
      ],
      {
        mocks: {
          ...defaultMocks,
          isInteractive: true,
        },
      },
    )

    const [{default: defaultOrg, source}] = mocks.search.mock.calls[0]
    expect(defaultOrg).toBe('org-123')
    expect(await source(undefined)).toEqual([
      {name: 'Create new organization', value: '-new-'},
      new Separator(),
      {name: 'Test Organization [org-123]', value: 'org-123'},
    ])

    if (error) throw error
  })

  test('returns `Unknown project` if project/organization call fails and in unattended mode with project id provided', async () => {
    mocks.listDatasets.mockResolvedValueOnce([{aclMode: 'public', name: 'production'}])
    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      uri: '/features',
    }).reply(200, ['privateDataset'])

    mocks.listProjects.mockRejectedValueOnce(new Error('Internal Server Error'))

    setupInitSuccessMocks('test-project-123')

    const {error} = await testCommand(
      InitCommand,
      [
        '--yes',
        '--project=test-project-123',
        '--dataset=production',
        '--output-path=/tmp/test',
        '--no-typescript',
        '--no-overwrite-files',
      ],
      {
        mocks: {
          ...defaultMocks,
        },
      },
    )

    // The command will eventually error out during setup, but that's after getProjectDetails
    // The fact it doesn't throw during getProjectDetails means "Unknown project" was returned
    if (error) throw error
  })

  test('throws error if project/organization call fails and not in unattended mode', async () => {
    mockApi({
      apiVersion: ORGANIZATIONS_API_VERSION,
      uri: '/organizations',
    }).reply(500, {message: 'Internal Server Error'})

    const {error} = await testCommand(InitCommand, [], {
      mocks: {
        ...defaultMocks,
        isInteractive: true,
      },
    })

    expect(error).toBeDefined()
    expect(error?.message).toContain('Failed to communicate with the Sanity API')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('throws error if no projects are returned and in unattended mode', async () => {
    mocks.listProjects.mockResolvedValueOnce([])

    const {error} = await testCommand(
      InitCommand,
      ['--yes', '--project=some-project', '--dataset=production', '--output-path=/tmp/test'],
      {
        mocks: {
          ...defaultMocks,
        },
      },
    )

    expect(error?.message).toContain('No projects found for current user')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('throws error if project flag is passed and is not present in retrieved project list', async () => {
    mocks.listProjects.mockResolvedValueOnce([
      {
        createdAt: '2024-01-01T00:00:00Z',
        displayName: 'Existing Project',
        id: 'project-123',
      },
    ])

    const {error} = await testCommand(InitCommand, ['--project=non-existent-project'], {
      mocks: {
        ...defaultMocks,
        isInteractive: true,
      },
    })

    expect(error?.message).toBe(
      'Given project ID (non-existent-project) not found, or you do not have access to it',
    )
    expect(error?.oclif?.exit).toBe(1)
  })

  test('throws error if organization flag is passed and is not present in retrieved organization list', async () => {
    mocks.listProjects.mockResolvedValueOnce([
      {
        createdAt: '2024-01-01T00:00:00Z',
        displayName: 'Existing Project',
        id: 'project-123',
      },
    ])

    mockApi({
      apiVersion: ORGANIZATIONS_API_VERSION,
      uri: '/organizations',
    }).reply(200, [
      {
        id: 'org-123',
        name: 'Existing Organization',
        slug: 'existing-organization',
      },
    ])

    const {error} = await testCommand(InitCommand, ['--organization=non-existent-org'], {
      mocks: {
        ...defaultMocks,
        isInteractive: true,
      },
    })

    expect(error?.message).toBe(
      'Given organization ID (non-existent-org) not found, or you do not have access to it',
    )
    expect(error?.oclif?.exit).toBe(1)
  })

  test('prompts user for project name when it is their first project', async () => {
    mocks.listProjects.mockResolvedValueOnce([])

    mockApi({
      apiVersion: ORGANIZATIONS_API_VERSION,
      uri: '/organizations',
    }).reply(200, [
      {
        id: 'org-123',
        name: 'Test Organization',
        slug: 'test-organization',
      },
    ])

    mockApi({
      apiVersion: ORGANIZATION_PERMISSIONS_API_VERSION,
      query: {permissions: 'sanity.organization.projects.attach'},
      uri: '/access/organization/org-123/user-permissions/me/check',
    }).reply(200, {
      data: {'sanity.organization.projects.attach': true},
    })

    mocks.input.mockResolvedValueOnce('My First Project')
    mocks.search.mockResolvedValueOnce('org-123')

    mockApi({
      apiVersion: CREATE_PROJECT_API_VERSION,
      method: 'post',
      uri: '/projects',
    }).reply(200, {
      displayName: 'Test Project',
      projectId: 'new-project-123',
    })

    mocks.listDatasets.mockResolvedValueOnce([
      {
        aclMode: 'public',
        name: 'production',
      },
    ])

    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      method: 'get',
      uri: '/features',
    }).reply(200, ['privateDatase'])

    const {stdout} = await testCommand(InitCommand, ['--bare', '--dataset=production'], {
      mocks: {
        ...defaultMocks,
        isInteractive: true,
      },
    })

    expect(mocks.input).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Project name:',
      }),
    )

    expect(stdout).toContain('Below are your project details')
    expect(stdout).toContain('Project ID: new-project-123')
    expect(stdout).toContain('Dataset: production')
  })

  test('prompts user to select existing project', async () => {
    mocks.listProjects.mockResolvedValueOnce([
      {
        createdAt: '2024-01-01T00:00:00Z',
        displayName: 'Project One',
        id: 'project-1',
      },
      {
        createdAt: '2024-01-02T00:00:00Z',
        displayName: 'Project Two',
        id: 'project-2',
      },
    ])

    mockApi({
      apiVersion: ORGANIZATIONS_API_VERSION,
      uri: '/organizations',
    }).reply(200, [
      {
        id: 'org-123',
        name: 'Test Organization',
        slug: 'test-organization',
      },
    ])

    mocks.search.mockResolvedValueOnce('project-1')

    mocks.listDatasets.mockResolvedValueOnce([
      {
        aclMode: 'public',
        name: 'production',
      },
    ])

    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      method: 'get',
      uri: '/features',
    }).reply(200, ['privateDatase'])

    const {stdout} = await testCommand(InitCommand, ['--bare', '--dataset=production'], {
      mocks: {
        ...defaultMocks,
        isInteractive: true,
      },
    })

    const [{message, source}] = mocks.search.mock.calls[0]
    expect(message).toBe('Create a new project or select an existing one')
    expect(await source(undefined)).toEqual([
      {name: 'Create new project', value: 'new'},
      new Separator(),
      {name: 'Project Two (project-2)', value: 'project-2'},
      {name: 'Project One (project-1)', value: 'project-1'},
    ])

    expect(stdout).toContain('Below are your project details')
    expect(stdout).toContain('Project ID: project-1')
    expect(stdout).toContain('Dataset: production')
  })

  test('prompts user to create project and select organization if they select to create a new project', async () => {
    mocks.listProjects.mockResolvedValueOnce([
      {
        createdAt: '2024-01-01T00:00:00Z',
        displayName: 'Existing Project',
        id: 'project-1',
      },
    ])

    mockApi({
      apiVersion: ORGANIZATIONS_API_VERSION,
      uri: '/organizations',
    }).reply(200, [
      {
        id: 'org-123',
        name: 'Test Organization',
        slug: 'test-organization',
      },
    ])

    mockApi({
      apiVersion: ORGANIZATION_PERMISSIONS_API_VERSION,
      query: {permissions: 'sanity.organization.projects.attach'},
      uri: '/access/organization/org-123/user-permissions/me/check',
    }).reply(200, {
      data: {'sanity.organization.projects.attach': true},
    })

    mocks.search.mockResolvedValueOnce('new')
    mocks.input.mockResolvedValueOnce('New Project')
    mocks.search.mockResolvedValueOnce('org-123')

    mockApi({
      apiVersion: CREATE_PROJECT_API_VERSION,
      method: 'post',
      uri: '/projects',
    }).reply(200, {
      displayName: 'Test Project',
      projectId: 'new-project-456',
    })

    mocks.listDatasets.mockResolvedValueOnce([
      {
        aclMode: 'public',
        name: 'production',
      },
    ])

    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      method: 'get',
      uri: '/features',
    }).reply(200, ['privateDatase'])

    const {stdout} = await testCommand(InitCommand, ['--bare', '--dataset=production'], {
      mocks: {
        ...defaultMocks,
        isInteractive: true,
      },
    })

    expect(mocks.search).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Create a new project or select an existing one',
      }),
    )

    expect(mocks.input).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Project name:',
      }),
    )

    expect(mocks.search).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Select organization:',
      }),
    )

    expect(stdout).toContain('Below are your project details')
    expect(stdout).toContain('Project ID: new-project-456')
    expect(stdout).toContain('Dataset: production')
  })

  test('--dashboard passes the organization ID of the selected project to the scaffolded studio', async () => {
    mocks.listProjects.mockResolvedValueOnce([
      {
        createdAt: '2024-01-01T00:00:00Z',
        displayName: 'Project One',
        id: 'project-1',
        organizationId: 'org-of-project-1',
      },
    ])

    mockApi({
      apiVersion: ORGANIZATIONS_API_VERSION,
      uri: '/organizations',
    }).reply(200, [{id: 'org-of-project-1', name: 'Test Organization', slug: 'test-org'}])

    mocks.search.mockResolvedValueOnce('project-1')
    mocks.listDatasets.mockResolvedValueOnce([{aclMode: 'public', name: 'production'}])
    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      method: 'get',
      uri: '/features',
    }).reply(200, [])
    setupInitSuccessMocks('project-1')

    const {error} = await testCommand(
      InitCommand,
      [
        '--dashboard',
        '--dataset=production',
        '--template=clean',
        '--output-path=./test-project',
        '--typescript',
        '--no-git',
      ],
      {mocks: {...defaultMocks, isInteractive: true}},
    )
    if (error) throw error

    expect(bootstrapTemplate).toHaveBeenCalledWith(
      expect.objectContaining({organizationId: 'org-of-project-1', workbench: true}),
    )
  })

  test('--dashboard passes the chosen organization ID to the scaffolded studio for a new project', async () => {
    mocks.listProjects.mockResolvedValueOnce([
      {
        createdAt: '2024-01-01T00:00:00Z',
        displayName: 'Existing Project',
        id: 'project-1',
      },
    ])

    mockApi({
      apiVersion: ORGANIZATIONS_API_VERSION,
      uri: '/organizations',
    }).reply(200, [{id: 'org-123', name: 'Test Organization', slug: 'test-organization'}])

    mockApi({
      apiVersion: ORGANIZATION_PERMISSIONS_API_VERSION,
      query: {permissions: 'sanity.organization.projects.attach'},
      uri: '/access/organization/org-123/user-permissions/me/check',
    }).reply(200, {
      data: {'sanity.organization.projects.attach': true},
    })

    mocks.search.mockResolvedValueOnce('new')
    mocks.input.mockResolvedValueOnce('New Project')
    mocks.search.mockResolvedValueOnce('org-123')

    mockApi({
      apiVersion: CREATE_PROJECT_API_VERSION,
      method: 'post',
      uri: '/projects',
    }).reply(200, {displayName: 'New Project', projectId: 'new-project-456'})

    mocks.listDatasets.mockResolvedValueOnce([{aclMode: 'public', name: 'production'}])
    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      method: 'get',
      uri: '/features',
    }).reply(200, [])
    setupInitSuccessMocks('new-project-456')

    const {error} = await testCommand(
      InitCommand,
      [
        '--dashboard',
        '--dataset=production',
        '--template=clean',
        '--output-path=./test-project',
        '--typescript',
        '--no-git',
      ],
      {mocks: {...defaultMocks, isInteractive: true}},
    )
    if (error) throw error

    expect(bootstrapTemplate).toHaveBeenCalledWith(
      expect.objectContaining({organizationId: 'org-123', workbench: true}),
    )
  })

  test('reuses an existing named dataset in unattended mode without changing its visibility', async () => {
    mocks.listProjects.mockResolvedValueOnce([
      {
        createdAt: '2024-01-01T00:00:00Z',
        displayName: 'Test Project',
        id: 'test-project-123',
      },
    ])

    mocks.listDatasets.mockResolvedValueOnce([{aclMode: 'private', name: 'production'}])
    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      uri: '/features',
    }).reply(200, ['privateDataset'])

    setupInitSuccessMocks('test-project-123')

    const {error} = await testCommand(
      InitCommand,
      [
        '--yes',
        '--project=test-project-123',
        '--dataset=production',
        '--visibility=public',
        '--output-path=/tmp/test',
      ],
      {
        mocks: {...defaultMocks},
      },
    )

    if (error) throw error

    expect(mocks.createDataset).not.toHaveBeenCalled()
    expect(bootstrapTemplate).toHaveBeenCalledWith(expect.objectContaining({dataset: 'production'}))
  })

  test.each([
    {aclMode: 'public', features: ['privateDataset'], visibility: undefined},
    {aclMode: 'public', features: ['privateDataset'], visibility: 'public'},
    {aclMode: 'private', features: ['privateDataset'], visibility: 'private'},
    {aclMode: 'public', features: [], visibility: 'private'},
  ])(
    'creates a missing named dataset unattended with visibility=$visibility as $aclMode',
    async ({aclMode, features, visibility}) => {
      mocks.listProjects.mockResolvedValueOnce([
        {createdAt: '2024-01-01T00:00:00Z', displayName: 'Test Project', id: 'test-project-123'},
      ])
      mocks.listDatasets.mockResolvedValueOnce([{aclMode: 'public', name: 'production'}])
      mockApi({
        apiVersion: PROJECT_FEATURES_API_VERSION,
        uri: '/features',
      }).reply(200, features)
      setupInitSuccessMocks('test-project-123')

      const {error} = await testCommand(
        InitCommand,
        [
          '--yes',
          '--project=test-project-123',
          '--dataset=staging',
          '--output-path=/tmp/test',
          ...(visibility ? [`--visibility=${visibility}`] : []),
        ],
        {mocks: defaultMocks},
      )

      if (error) throw error

      expect(mocks.createDataset).toHaveBeenCalledExactlyOnceWith(
        'staging',
        expect.objectContaining({aclMode}),
      )
      expect(bootstrapTemplate).toHaveBeenCalledWith(expect.objectContaining({dataset: 'staging'}))
      expect(mocks.select).not.toHaveBeenCalled()
      expect(mocks.search).not.toHaveBeenCalled()
    },
  )

  test('defaults to "production" dataset in unattended mode when no dataset flag is provided', async () => {
    mocks.listProjects.mockResolvedValueOnce([
      {
        createdAt: '2024-01-01T00:00:00Z',
        displayName: 'Test Project',
        id: 'test-project-123',
      },
    ])

    mocks.listDatasets.mockResolvedValueOnce([])

    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      method: 'get',
      uri: '/features',
    }).reply(200, [])

    mocks.createDataset.mockResolvedValueOnce(undefined)

    setupInitSuccessMocks('test-project-123')

    const {error, stdout} = await testCommand(
      InitCommand,
      ['--yes', '--project=test-project-123', '--output-path=/tmp/test'],
      {
        mocks: {...defaultMocks},
      },
    )

    if (error) throw error

    expect(mocks.createDataset).toHaveBeenCalledWith(
      'production',
      expect.objectContaining({aclMode: 'public'}),
    )
    expect(stdout).toContain('Dataset created successfully')
  })

  test('respects --visibility=private flag in unattended mode when project supports private datasets', async () => {
    mocks.listProjects.mockResolvedValueOnce([
      {
        createdAt: '2024-01-01T00:00:00Z',
        displayName: 'Test Project',
        id: 'test-project-123',
      },
    ])

    mocks.listDatasets.mockResolvedValueOnce([])

    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      method: 'get',
      uri: '/features',
    }).reply(200, ['privateDataset'])

    mocks.createDataset.mockResolvedValueOnce(undefined)

    setupInitSuccessMocks('test-project-123')

    const {error, stdout} = await testCommand(
      InitCommand,
      ['--yes', '--project=test-project-123', '--output-path=/tmp/test', '--visibility=private'],
      {
        mocks: {...defaultMocks},
      },
    )

    if (error) throw error

    expect(mocks.createDataset).toHaveBeenCalledWith(
      'production',
      expect.objectContaining({aclMode: 'private'}),
    )
    expect(stdout).toContain('Dataset created successfully')
  })

  test('falls back to public dataset in unattended mode when --visibility=private but project lacks privateDataset feature', async () => {
    mocks.listProjects.mockResolvedValueOnce([
      {
        createdAt: '2024-01-01T00:00:00Z',
        displayName: 'Test Project',
        id: 'test-project-123',
      },
    ])

    mocks.listDatasets.mockResolvedValueOnce([])

    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      method: 'get',
      uri: '/features',
    }).reply(200, [])

    mocks.createDataset.mockResolvedValueOnce(undefined)

    setupInitSuccessMocks('test-project-123')

    const {error, stderr} = await testCommand(
      InitCommand,
      ['--yes', '--project=test-project-123', '--output-path=/tmp/test', '--visibility=private'],
      {
        mocks: {...defaultMocks},
      },
    )

    if (error) throw error

    expect(mocks.createDataset).toHaveBeenCalledWith(
      'production',
      expect.objectContaining({aclMode: 'public'}),
    )
    expect(stderr).toContain('Warning: Private datasets are not available for this project.')
  })

  test('uses existing "production" dataset in unattended mode without creating a new one', async () => {
    mocks.listProjects.mockResolvedValueOnce([
      {
        createdAt: '2024-01-01T00:00:00Z',
        displayName: 'Test Project',
        id: 'test-project-123',
      },
    ])

    mocks.listDatasets.mockResolvedValueOnce([{aclMode: 'public', name: 'production'}])

    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      method: 'get',
      uri: '/features',
    }).reply(200, [])

    setupInitSuccessMocks('test-project-123')

    const {error} = await testCommand(
      InitCommand,
      ['--yes', '--project=test-project-123', '--output-path=/tmp/test'],
      {
        mocks: {...defaultMocks},
      },
    )

    if (error) throw error

    expect(mocks.createDataset).not.toHaveBeenCalled()
  })

  test('throws warn if visibility flag is provided but not available as a project feature', async () => {
    mocks.listProjects.mockResolvedValueOnce([
      {
        createdAt: '2024-01-01T00:00:00Z',
        displayName: 'Test Project',
        id: 'test-project-123',
      },
    ])

    mocks.listDatasets.mockResolvedValueOnce([])

    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      method: 'get',
      uri: '/features',
    }).reply(200, ['privateDatase'])

    setupInitSuccessMocks('test-project-123')

    const {error, stderr} = await testCommand(
      InitCommand,
      [
        '--project=test-project-123',
        '--dataset=production',
        '--visibility=private',
        '--output-path=/tmp/test',
        '--no-typescript',
        '--no-overwrite-files',
        '--template=clean',
      ],
      {
        mocks: {
          ...defaultMocks,
          isInteractive: true,
        },
      },
    )

    expect(error?.message).toBeUndefined()
    expect(stderr).toContain('Warning: Private datasets are not available for this project.')
  })

  test('prompts user to create dataset if dataset from flag does not exits', async () => {
    mocks.listProjects.mockResolvedValueOnce([
      {
        createdAt: '2024-01-01T00:00:00Z',
        displayName: 'Test Project',
        id: 'test-project-123',
      },
    ])

    mocks.listDatasets.mockResolvedValueOnce([
      {
        aclMode: 'public',
        name: 'production',
      },
    ])

    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      method: 'get',
      uri: '/features',
    }).reply(200, ['privateDatase'])

    const {stdout} = await testCommand(
      InitCommand,
      ['--project=test-project-123', '--dataset=staging', '--bare'],
      {
        mocks: {
          ...defaultMocks,
          isInteractive: true,
        },
      },
    )

    expect(stdout).toContain('Below are your project details')
    expect(stdout).toContain('Project ID: test-project-123')
    expect(stdout).toContain('Dataset: staging')
  })

  test('prompts user to create dataset if none exist', async () => {
    mocks.listProjects.mockResolvedValue([
      {
        createdAt: '2024-01-01T00:00:00Z',
        displayName: 'Test Project',
        id: 'test-project-123',
      },
    ])

    mocks.listDatasets.mockResolvedValueOnce([])

    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      method: 'get',
      uri: '/features',
    }).reply(200, ['privateDataset'])

    mocks.confirm.mockResolvedValueOnce(false)
    mocks.input.mockResolvedValueOnce('production')
    mocks.select.mockResolvedValueOnce('private')
    mocks.createDataset.mockResolvedValueOnce(undefined)

    const {stdout} = await testCommand(InitCommand, ['--project=test-project-123', '--bare'], {
      mocks: {
        ...defaultMocks,
        isInteractive: true,
      },
    })

    expect(mocks.confirm).toHaveBeenCalledWith({
      default: true,
      message: 'Use the default dataset configuration?',
    })

    expect(mocks.input).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Name of your first dataset:',
      }),
    )

    expect(mocks.select).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Dataset visibility',
      }),
    )

    expect(stdout).toContain('Below are your project details')
    expect(stdout).toContain('Project ID: test-project-123')
    expect(stdout).toContain('Dataset: production')
  })

  test('prompts user to select existing dataset', async () => {
    mocks.listProjects.mockResolvedValue([
      {
        createdAt: '2024-01-01T00:00:00Z',
        displayName: 'Test Project',
        id: 'test-project-123',
      },
    ])

    mocks.listDatasets.mockResolvedValueOnce([
      {
        aclMode: 'public',
        name: 'production',
      },
      {
        aclMode: 'public',
        name: 'staging',
      },
    ])

    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      method: 'get',
      uri: '/features',
    }).reply(200, ['privateDataset'])

    mocks.search.mockResolvedValueOnce('production')

    const {stdout} = await testCommand(InitCommand, ['--project=test-project-123', '--bare'], {
      mocks: {
        ...defaultMocks,
        isInteractive: true,
      },
    })

    const [{message, source}] = mocks.search.mock.calls[0]
    expect(message).toBe('Select dataset to use')
    expect(await source(undefined)).toEqual([
      {name: 'Create new dataset', value: 'new'},
      new Separator(),
      {name: 'production', value: 'production'},
      {name: 'staging', value: 'staging'},
    ])

    expect(stdout).toContain('Below are your project details')
    expect(stdout).toContain('Project ID: test-project-123')
    expect(stdout).toContain('Dataset: production')
  })

  test('prompts user to create dataset if they select to create a new dataset', async () => {
    mocks.listProjects.mockResolvedValue([
      {
        createdAt: '2024-01-01T00:00:00Z',
        displayName: 'Test Project',
        id: 'test-project-123',
      },
    ])

    mocks.listDatasets.mockResolvedValueOnce([
      {
        aclMode: 'public',
        name: 'production',
      },
    ])

    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      method: 'get',
      uri: '/features',
    }).reply(200, ['privateDataset'])

    mocks.search.mockResolvedValueOnce('new')
    mocks.input.mockResolvedValueOnce('staging')
    mocks.createDataset.mockResolvedValueOnce(undefined)

    const {stdout} = await testCommand(
      InitCommand,
      ['--project=test-project-123', '--bare', '--visibility=public'],
      {
        mocks: {
          ...defaultMocks,
          isInteractive: true,
        },
      },
    )

    expect(mocks.search).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Select dataset to use',
      }),
    )

    expect(mocks.input).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Dataset name:',
      }),
    )

    expect(stdout).toContain('Below are your project details')
    expect(stdout).toContain('Project ID: test-project-123')
    expect(stdout).toContain('Dataset: staging')
  })
})

describe('#init: promptForAppTemplateSetup', () => {
  afterEach(() => {
    vi.clearAllMocks()
    const pending = pendingMocks()
    cleanAll()
    expect(pending, 'pending mocks').toEqual([])
  })

  test('skip path: returns empty projectId/datasetName and does not fetch datasets or create anything', async () => {
    mockApi({
      apiVersion: ORGANIZATIONS_API_VERSION,
      uri: '/organizations',
    }).reply(200, [{id: 'org-123', name: 'Test Organization', slug: 'test-organization'}])

    mocks.listProjects.mockResolvedValueOnce([])

    mocks.search.mockResolvedValueOnce('org-123') // organization
    mocks.select.mockResolvedValueOnce('__skip__') // promptForAppTemplateSetup — skip

    const {error} = await testCommand(
      InitCommand,
      [
        '--template=app-quickstart',
        '--output-path=./test-project',
        '--no-typescript',
        '--no-overwrite-files',
      ],
      {
        mocks: {
          ...defaultMocks,
          isInteractive: true,
        },
      },
    )

    if (error) throw error

    // listProjects is called to populate the choice list, but no dataset or create APIs are invoked
    expect(mocks.listDatasets).not.toHaveBeenCalled()
    expect(mocks.createProject).not.toHaveBeenCalled()
    expect(mocks.createDataset).not.toHaveBeenCalled()
  })

  test('existing path: picks existing project from inline list and its dataset, returns populated values', async () => {
    mockApi({
      apiVersion: ORGANIZATIONS_API_VERSION,
      uri: '/organizations',
    }).reply(200, [{id: 'org-123', name: 'Test Organization', slug: 'test-organization'}])

    mocks.listProjects.mockResolvedValueOnce([
      {createdAt: '2024-01-01T00:00:00Z', displayName: 'Existing Project', id: 'existing-pid'},
    ])

    mocks.listDatasets.mockResolvedValueOnce([{aclMode: 'public', name: 'production'}])

    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      method: 'get',
      uri: '/features',
    }).reply(200, ['privateDataset'])

    mocks.search.mockResolvedValueOnce('org-123') // organization
    mocks.select.mockResolvedValueOnce('existing-pid') // inline project choice
    mocks.search.mockResolvedValueOnce('production') // dataset choice

    const {error} = await testCommand(
      InitCommand,
      [
        '--template=app-quickstart',
        '--output-path=./test-project',
        '--no-typescript',
        '--no-overwrite-files',
      ],
      {
        mocks: {
          ...defaultMocks,
          isInteractive: true,
        },
      },
    )

    if (error) throw error

    expect(mocks.listProjects).toHaveBeenCalled()
    expect(mocks.listDatasets).toHaveBeenCalled()
    expect(mocks.createProject).not.toHaveBeenCalled()
  })

  test('create path: picks "Create new project" then enters a name and dataset', async () => {
    mockApi({
      apiVersion: ORGANIZATIONS_API_VERSION,
      uri: '/organizations',
    }).reply(200, [{id: 'org-123', name: 'Test Organization', slug: 'test-organization'}])

    // POST /projects to create the new project
    mockApi({
      apiVersion: CREATE_PROJECT_API_VERSION,
      method: 'post',
      uri: '/projects',
    }).reply(200, {displayName: 'New App Project', projectId: 'new-app-pid'})

    mocks.listProjects.mockResolvedValueOnce([]) // no existing projects

    mocks.listDatasets.mockResolvedValueOnce([{aclMode: 'public', name: 'production'}])

    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      method: 'get',
      uri: '/features',
    }).reply(200, ['privateDataset'])

    mocks.search.mockResolvedValueOnce('org-123') // organization
    mocks.select.mockResolvedValueOnce('__new__') // promptForAppTemplateSetup — create new
    mocks.search.mockResolvedValueOnce('production') // dataset choice
    mocks.input.mockResolvedValueOnce('New App Project') // project name

    const {error} = await testCommand(
      InitCommand,
      [
        '--template=app-quickstart',
        '--output-path=./test-project',
        '--no-typescript',
        '--no-overwrite-files',
      ],
      {
        mocks: {
          ...defaultMocks,
          isInteractive: true,
        },
      },
    )

    if (error) throw error

    expect(mocks.listProjects).toHaveBeenCalled()
    expect(mocks.input).toHaveBeenCalledWith(expect.objectContaining({message: 'Project name:'}))
    expect(mocks.listDatasets).toHaveBeenCalled()
  })

  test('unattended with --project-name: creates project then returns populated values without interactive prompts', async () => {
    // createProjectFromName uses organization flag directly — no listOrganizations needed
    // POST /projects to create the named project
    mockApi({
      apiVersion: CREATE_PROJECT_API_VERSION,
      method: 'post',
      uri: '/projects',
    }).reply(200, {displayName: 'My App Project', projectId: 'new-app-pid-456'})

    // promptForAppTemplateSetup (unattended + newProject set) → getOrCreateProject
    // newProject takes the projectId fast path: listProjects only, no listOrganizations
    mocks.listProjects.mockResolvedValueOnce([
      {createdAt: '2024-01-01T00:00:00Z', displayName: 'My App Project', id: 'new-app-pid-456'},
    ])

    mocks.listDatasets.mockResolvedValueOnce([])
    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      uri: '/features',
    }).reply(200, ['privateDataset'])

    const {error} = await testCommand(
      InitCommand,
      [
        '--yes',
        '--template=app-quickstart',
        '--organization=org-123',
        '--project-name=My App Project',
        '--dataset=production',
        '--output-path=/tmp/test-app',
        '--no-typescript',
        '--no-overwrite-files',
      ],
      {
        mocks: {...defaultMocks},
      },
    )

    if (error) throw error

    // No interactive prompts — all driven by flags
    expect(mocks.select).not.toHaveBeenCalled()
    expect(mocks.search).not.toHaveBeenCalled()
    expect(mocks.listProjects).toHaveBeenCalled()
  })

  test('--dataset-default auto-names dataset "production" for app templates', async () => {
    mockApi({
      apiVersion: ORGANIZATIONS_API_VERSION,
      uri: '/organizations',
    }).reply(200, [{id: 'org-123', name: 'Test Organization', slug: 'test-organization'}])

    mockApi({
      apiVersion: CREATE_PROJECT_API_VERSION,
      method: 'post',
      uri: '/projects',
    }).reply(200, {displayName: 'New App Project', projectId: 'new-app-pid'})

    mocks.listProjects.mockResolvedValueOnce([])
    mocks.listDatasets.mockResolvedValueOnce([])
    mocks.createDataset.mockResolvedValueOnce(undefined)

    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      method: 'get',
      uri: '/features',
    }).reply(200, [])

    mocks.search.mockResolvedValueOnce('org-123') // organization
    mocks.select.mockResolvedValueOnce('__new__') // create new project
    mocks.input.mockResolvedValueOnce('New App Project') // project name

    const {error} = await testCommand(
      InitCommand,
      [
        '--template=app-quickstart',
        '--dataset-default',
        '--output-path=./test-project',
        '--no-typescript',
        '--no-overwrite-files',
      ],
      {
        mocks: {
          ...defaultMocks,
          isInteractive: true,
        },
      },
    )

    if (error) throw error

    expect(mocks.createDataset).toHaveBeenCalledWith(
      'production',
      expect.objectContaining({aclMode: 'public'}),
    )
    expect(mocks.input).not.toHaveBeenCalledWith(
      expect.objectContaining({message: 'Name of your first dataset:'}),
    )
  })

  test('unattended without --project: returns empty strings without any project/dataset API calls', async () => {
    const {error} = await testCommand(
      InitCommand,
      [
        '--yes',
        '--template=app-quickstart',
        '--organization=org-123',
        '--output-path=/tmp/test-app',
        '--no-typescript',
        '--no-overwrite-files',
      ],
      {
        mocks: {...defaultMocks},
      },
    )

    if (error) throw error

    expect(mocks.select).not.toHaveBeenCalled()

    expect(mocks.search).not.toHaveBeenCalled()
    expect(mocks.listProjects).not.toHaveBeenCalled()
    expect(mocks.listDatasets).not.toHaveBeenCalled()
  })

  test('interactive + --project + --dataset: skips org prompt and "Configure a project" prompt, reuses existing dataset', async () => {
    mocks.listProjects.mockResolvedValueOnce([
      {
        createdAt: '2024-01-01T00:00:00Z',
        displayName: 'App Project',
        id: 'existing-app-pid',
        organizationId: 'org-derived',
      },
    ])

    mocks.listDatasets.mockResolvedValueOnce([{aclMode: 'public', name: 'production'}])

    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      method: 'get',
      uri: '/features',
    }).reply(200, ['privateDataset'])

    const {error} = await testCommand(
      InitCommand,
      [
        '--template=app-quickstart',
        '--project=existing-app-pid',
        '--dataset=production',
        '--output-path=./test-project',
        '--no-typescript',
        '--no-overwrite-files',
      ],
      {
        mocks: {
          ...defaultMocks,
          isInteractive: true,
        },
      },
    )

    if (error) throw error

    // Neither the org prompt nor the "Configure a project for this app?" prompt should fire
    expect(mocks.search).not.toHaveBeenCalled()
    expect(mocks.select).not.toHaveBeenCalledWith(
      expect.objectContaining({message: 'Configure a project for this app?'}),
    )
    expect(mocks.createDataset).not.toHaveBeenCalled()
  })

  test('SDK-1314: unattended + --project + --dataset without --organization succeeds without prompts', async () => {
    mocks.listDatasets.mockResolvedValueOnce([{aclMode: 'public', name: 'production'}])
    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      uri: '/features',
    }).reply(200, ['privateDataset'])

    mocks.listProjects.mockResolvedValueOnce([
      {
        createdAt: '2024-01-01T00:00:00Z',
        displayName: 'App Project',
        id: 'existing-app-pid',
        organizationId: 'org-derived',
      },
    ])

    const {error} = await testCommand(
      InitCommand,
      [
        '--yes',
        '--template=app-quickstart',
        '--project=existing-app-pid',
        '--dataset=production',
        '--output-path=/tmp/test-app',
        '--no-typescript',
        '--no-overwrite-files',
      ],
      {
        mocks: {...defaultMocks},
      },
    )

    if (error) throw error

    expect(mocks.select).not.toHaveBeenCalled()

    expect(mocks.search).not.toHaveBeenCalled()
    expect(mocks.createDataset).not.toHaveBeenCalled()
  })

  test('unattended + --project=<not-in-list> errors instead of silently falling through', async () => {
    mocks.listProjects.mockResolvedValueOnce([
      {
        createdAt: '2024-01-01T00:00:00Z',
        displayName: 'Some Other Project',
        id: 'real-pid',
        organizationId: 'org-123',
      },
    ])

    const {error} = await testCommand(
      InitCommand,
      [
        '--yes',
        '--template=app-quickstart',
        '--project=nonexistent-pid',
        '--dataset=production',
        '--output-path=/tmp/test-app',
        '--no-typescript',
        '--no-overwrite-files',
      ],
      {
        mocks: {...defaultMocks},
      },
    )

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('nonexistent-pid')
    expect(error?.message).toContain('not found')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('unattended without --project and without --organization: errors with helpful message', async () => {
    const {error} = await testCommand(
      InitCommand,
      [
        '--yes',
        '--template=app-quickstart',
        '--output-path=/tmp/test-app',
        '--no-typescript',
        '--no-overwrite-files',
      ],
      {
        mocks: {...defaultMocks},
      },
    )

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('--organization')
    expect(error?.message).toContain('--project')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
  })
})
