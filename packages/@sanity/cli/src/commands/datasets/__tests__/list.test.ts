import {createTestClient, mockApi, testCommand} from '@sanity/cli-test'
import {cleanAll, pendingMocks} from 'nock'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {promptForProject} from '../../../prompts/promptForProject.js'
import {DATASET_API_VERSION, type DatasetAliasDefinition} from '../../../services/datasets.js'
import {ListDatasetCommand} from '../list.js'

const mockListDatasets = vi.hoisted(() => vi.fn())
const mockGetProjectCliClient = vi.hoisted(() => vi.fn())
const testProjectId = vi.hoisted(() => 'test-project')
const testToken = vi.hoisted(() => 'test-token')

vi.mock('@sanity/cli-core', async () => {
  const actual = await vi.importActual('@sanity/cli-core')

  // Dynamically create a test client based on the projectId passed to getProjectCliClient,
  // so that HTTP requests target the correct host (e.g. other-project.api.sanity.io).
  mockGetProjectCliClient.mockImplementation((options?: {projectId?: string}) => {
    const client = createTestClient({
      apiVersion: 'v2025-09-16',
      projectId: options?.projectId ?? testProjectId,
      token: testToken,
    })
    return Promise.resolve({
      datasets: {
        list: mockListDatasets,
      } as never,
      request: client.request,
    })
  })

  return {
    ...actual,
    getProjectCliClient: mockGetProjectCliClient,
  }
})

// Mock promptForProject to simulate non-interactive behavior (throws NonInteractiveError)
// so that getProjectId falls through to the standard error in tests without a project ID.
vi.mock('../../../prompts/promptForProject.js', async () => {
  const {NonInteractiveError} =
    await vi.importActual<typeof import('@sanity/cli-core')>('@sanity/cli-core')
  return {
    promptForProject: vi.fn().mockRejectedValue(new NonInteractiveError('select')),
  }
})

const {getCheckoutBlueprint, hasBlueprintConfig} = vi.hoisted(() => ({
  getCheckoutBlueprint: vi.fn(),
  hasBlueprintConfig: vi.fn(),
}))
vi.mock('../../../util/checkoutBlueprint.js', () => ({getCheckoutBlueprint, hasBlueprintConfig}))
vi.mock('../../../services/blueprints.js', () => ({
  getDeployedStack: async () => ({
    resources: [{externalId: 'linked-project:production', type: 'sanity.project.dataset'}],
  }),
}))

const defaultMocks = {
  cliConfig: {api: {projectId: testProjectId}},
  projectRoot: {
    directory: '/test/path',
    path: '/test/path/sanity.config.ts',
    type: 'studio' as const,
  },
  token: testToken,
}

describe('#dataset:list', () => {
  afterEach(() => {
    vi.clearAllMocks()
    const pending = pendingMocks()
    cleanAll()
    expect(pending, 'pending mocks').toEqual([])
  })

  test('lists datasets successfully', async () => {
    mockListDatasets.mockResolvedValue([
      {name: 'production'} as never,
      {name: 'test'} as never,
      {name: 'development'} as never,
    ])
    mockApi({
      apiVersion: DATASET_API_VERSION,
      method: 'get',
      projectId: testProjectId,
      uri: `/aliases`,
    }).reply(200, [])

    const {stdout} = await testCommand(ListDatasetCommand, [], {
      mocks: defaultMocks,
    })

    expect(stdout).toBe('production\ntest\ndevelopment\n')
  })

  test.each([
    {args: [], hasConfig: true, project: 'test-project', readsLink: false},
    {args: ['--no-blueprints'], hasConfig: true, project: 'test-project', readsLink: false},
    {args: [], hasConfig: false, project: 'test-project', readsLink: false},
    {args: ['--blueprints'], hasConfig: true, project: 'linked-project', readsLink: true},
    {
      args: ['--blueprints', '--project', 'explicit-project'],
      hasConfig: true,
      project: 'explicit-project',
      readsLink: true,
    },
  ])(
    'lists datasets for $project with $args and Blueprint config $hasConfig',
    async ({args, hasConfig, project, readsLink}) => {
      hasBlueprintConfig.mockReturnValue(hasConfig)
      getCheckoutBlueprint.mockReturnValue({
        scopeId: 'linked-project',
        scopeType: 'project',
        stackId: 'ST-linked',
      })
      mockListDatasets.mockResolvedValue([{name: 'production'}])
      mockApi({
        apiVersion: DATASET_API_VERSION,
        method: 'get',
        projectId: project,
        uri: '/aliases',
      }).reply(200, [{datasetName: 'production', name: 'live'}])

      const {error, stdout} = await testCommand(ListDatasetCommand, args, {mocks: defaultMocks})

      expect(error).toBeUndefined()
      expect(stdout).toBe('production\n~live -> production\n')
      expect(getCheckoutBlueprint).toHaveBeenCalledTimes(Number(readsLink))
    },
  )

  test.each([
    {args: ['--project', 'chosen-project'], isInteractive: false},
    {args: [], isInteractive: true},
  ])(
    'lists datasets in an unlinked Blueprint with project arguments $args and a terminal $isInteractive',
    async ({args, isInteractive}) => {
      hasBlueprintConfig.mockReturnValueOnce(true)
      getCheckoutBlueprint.mockReturnValueOnce(undefined)
      if (isInteractive) vi.mocked(promptForProject).mockResolvedValueOnce('chosen-project')
      mockListDatasets.mockResolvedValue([{name: 'production'}])
      mockApi({
        apiVersion: DATASET_API_VERSION,
        method: 'get',
        projectId: 'chosen-project',
        uri: '/aliases',
      }).reply(200, [])

      const {error, stdout} = await testCommand(ListDatasetCommand, ['--blueprints', ...args], {
        mocks: {...defaultMocks, isInteractive},
      })

      expect(error).toBeUndefined()
      expect(stdout).toBe('production\n')
      expect(mockGetProjectCliClient).toHaveBeenCalledWith(
        expect.objectContaining({projectId: 'chosen-project'}),
      )
      if (isInteractive) {
        expect(promptForProject).toHaveBeenCalledExactlyOnceWith({
          preferredProjectIds: new Set(),
          requiredPermissions: [{grant: 'read', permission: 'sanity.project.datasets'}],
        })
      } else {
        expect(promptForProject).not.toHaveBeenCalled()
      }
    },
  )

  test('asks for a project flag in an unattended unlinked Blueprint', async () => {
    hasBlueprintConfig.mockReturnValueOnce(true)
    getCheckoutBlueprint.mockReturnValueOnce(undefined)

    const {error} = await testCommand(ListDatasetCommand, ['--blueprints'], {
      mocks: {...defaultMocks, isInteractive: false},
    })

    expect(error?.message).toBe('Project is required. Try again with `--project <project-id>`.')
    expect(error?.oclif?.exit).toBe(2)
    expect(promptForProject).not.toHaveBeenCalled()
    expect(mockListDatasets).not.toHaveBeenCalled()
  })

  test('lists dataset names and aliases without write access details by default', async () => {
    mockListDatasets.mockResolvedValue([
      {name: 'production', writeAccess: 'readOnly', writeAccessReason: 'plan'},
      {name: 'test', writeAccess: 'readWrite', writeAccessReason: null},
    ])
    mockApi({
      apiVersion: DATASET_API_VERSION,
      method: 'get',
      projectId: testProjectId,
      uri: `/aliases`,
    }).reply(200, [
      {datasetName: 'production', name: 'prod'},
      {datasetName: 'test', name: 'staging'},
    ])

    const {stdout} = await testCommand(ListDatasetCommand, [], {
      mocks: defaultMocks,
    })
    expect(stdout).toBe('production\ntest\n~prod -> production\n~staging -> test\n')
  })

  test('lists datasets with write access details and aliases as JSON', async () => {
    const datasets = [
      {name: 'production', writeAccess: 'readWrite', writeAccessReason: null},
      {name: 'staging', writeAccess: 'readOnly', writeAccessReason: 'plan'},
      {name: 'development', writeAccess: 'readOnly', writeAccessReason: 'incident'},
    ]
    const aliases = [{datasetName: 'production', name: 'live'}]
    mockListDatasets.mockResolvedValue(datasets)
    mockApi({
      apiVersion: DATASET_API_VERSION,
      method: 'get',
      projectId: testProjectId,
      uri: '/aliases',
    }).reply(200, aliases)

    const {error, stdout} = await testCommand(ListDatasetCommand, ['--json'], {
      mocks: defaultMocks,
    })

    expect(error).toBeUndefined()
    expect(JSON.parse(stdout)).toEqual({aliases, datasets})
  })

  test('handles unlinked aliases', async () => {
    mockListDatasets.mockResolvedValue([{name: 'production'} as never])
    mockApi({
      apiVersion: DATASET_API_VERSION,
      method: 'get',
      projectId: testProjectId,
      uri: `/aliases`,
    }).reply(200, [
      {datasetName: 'production', name: 'prod'},
      {datasetName: null, name: 'old'},
    ] as DatasetAliasDefinition[])

    const {stdout} = await testCommand(ListDatasetCommand, [], {
      mocks: defaultMocks,
    })
    expect(stdout).toBe('production\n~prod -> production\n~old -> <unlinked>\n')
  })

  test('handles empty dataset list', async () => {
    mockListDatasets.mockResolvedValue([])
    mockApi({
      apiVersion: DATASET_API_VERSION,
      method: 'get',
      projectId: testProjectId,
      uri: `/aliases`,
    }).reply(200, [])

    const {stdout} = await testCommand(ListDatasetCommand, [], {
      mocks: defaultMocks,
    })
    expect(stdout).toBe('No datasets found for this project.\n')
  })

  test.each([
    {args: [], expectDiagnostic: false, expected: 'production\n'},
    {
      args: ['--json'],
      expectDiagnostic: true,
      expected: {aliases: [], datasets: [{name: 'production'}]},
    },
  ])('handles alias fetch failure with $args', async ({args, expectDiagnostic, expected}) => {
    mockListDatasets.mockResolvedValue([{name: 'production'} as never])
    mockApi({
      apiVersion: DATASET_API_VERSION,
      method: 'get',
      projectId: testProjectId,
      uri: `/aliases`,
    }).reply(500, {
      error: 'Alias service unavailable',
      message: 'Alias service unavailable',
    })

    const {error, stderr, stdout} = await testCommand(ListDatasetCommand, args, {
      mocks: defaultMocks,
    })
    expect(error).toBeUndefined()
    expect(args.length === 0 ? stdout : JSON.parse(stdout)).toEqual(expected)
    if (expectDiagnostic) {
      expect(stderr).toContain('Warning: Could not fetch dataset aliases:')
    } else {
      expect(stderr).toBe('')
    }
  })

  test('does not open interactive project picker when --json is passed without a project', async () => {
    const previousExitCode = process.exitCode
    try {
      const {stdout} = await testCommand(ListDatasetCommand, ['--json'], {
        mocks: {
          ...defaultMocks,
          cliConfig: {},
          isInteractive: true,
        },
      })

      expect(JSON.parse(stdout)).toMatchObject({
        error: {
          message: expect.stringContaining('Unable to determine project ID'),
        },
      })
      expect(process.exitCode).toBe(1)
      expect(promptForProject).not.toHaveBeenCalled()
      expect(mockListDatasets).not.toHaveBeenCalled()
    } finally {
      process.exitCode = previousExitCode
    }
  })

  test('handles API errors when listing datasets ', async () => {
    const listError = new Error('Internal Server Error')
    Object.assign(listError, {statusCode: 500})
    mockListDatasets.mockRejectedValue(listError)
    mockApi({
      apiVersion: DATASET_API_VERSION,
      method: 'get',
      projectId: testProjectId,
      uri: `/aliases`,
    }).reply(200, [])

    const {error} = await testCommand(ListDatasetCommand, [], {
      mocks: defaultMocks,
    })
    expect(error?.message).toContain('Dataset list retrieval failed')
    expect(error?.message).toContain('Internal Server Error')
    expect(error?.oclif?.exit).toBe(1)
  })
})
