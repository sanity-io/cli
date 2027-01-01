import {ProjectRootNotFoundError} from '@sanity/cli-core'
import {exitCodes} from '@sanity/cli-core/ExitCodes'
import {convertToSystemPath, mockApi, testCommand} from '@sanity/cli-test'
import {cleanAll, pendingMocks} from 'nock'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {getGraphQLAPIs} from '../../../actions/graphql/getGraphQLAPIs.js'
import {GRAPHQL_API_VERSION} from '../../../services/graphql.js'
import {Undeploy} from '../undeploy.js'

const {getCheckoutBlueprint, getDeployedStack, hasBlueprintConfig} = vi.hoisted(() => ({
  getCheckoutBlueprint: vi.fn(),
  getDeployedStack: vi.fn(),
  hasBlueprintConfig: vi.fn(),
}))
vi.mock('../../../util/checkoutBlueprint.js', () => ({getCheckoutBlueprint, hasBlueprintConfig}))
vi.mock('../../../services/blueprints.js', () => ({getDeployedStack}))

// Mock getGraphQLAPIs
vi.mock('../../../actions/graphql/getGraphQLAPIs.js', () => ({
  getGraphQLAPIs: vi.fn(),
}))

const testProjectId = 'test-project'

const defaultMocks = {
  cliConfig: {api: {dataset: 'production', projectId: testProjectId}},
  isInteractive: true,
  projectRoot: {
    directory: '/test/path',
    path: '/test/path/sanity.config.ts',
    type: 'studio' as const,
  },
  token: 'test-token',
}

const mockGetGraphQLAPIs = vi.mocked(getGraphQLAPIs)
const mockConfirm = vi.hoisted(() => vi.fn())

vi.mock('@sanity/cli-core/ux', async () => {
  const actual = await vi.importActual<typeof import('@sanity/cli-core/ux')>('@sanity/cli-core/ux')
  return {
    ...actual,
    confirm: mockConfirm,
  }
})

describe('graphql undeploy', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getCheckoutBlueprint.mockReset()
    getDeployedStack.mockReset()
    hasBlueprintConfig.mockReset()
  })

  afterEach(() => {
    const pending = pendingMocks()
    cleanAll()
    expect(pending, 'pending mocks').toEqual([])
  })

  test('successfully undeploys GraphQL API with default tag', async () => {
    mockConfirm.mockResolvedValueOnce(true)

    mockApi({
      apiVersion: GRAPHQL_API_VERSION,
      method: 'delete',
      projectId: 'test-project',
      uri: '/apis/graphql/production/default',
    }).reply(204)

    const {stdout} = await testCommand(Undeploy, [], {mocks: defaultMocks})

    expect(mockConfirm).toHaveBeenCalledWith({
      default: false,
      message: 'Delete the GraphQL API for dataset "production" in project test-project?',
    })
    expect(stdout).toBe('GraphQL API deleted\n')
  })

  test.each([
    {dataset: 'linked-dataset', flags: ['--blueprints'], projectId: 'linked-project'},
    {
      dataset: 'flag-dataset',
      flags: ['--blueprints', '--dataset', 'flag-dataset'],
      projectId: 'linked-project',
    },
    {
      dataset: 'flag-dataset',
      flags: ['--blueprints', '--project', 'flag-project', '--dataset', 'flag-dataset'],
      projectId: 'flag-project',
    },
    {dataset: 'production', flags: ['--no-blueprints'], projectId: testProjectId},
  ])('undeploys $projectId/$dataset with $flags', async ({dataset, flags, projectId}) => {
    hasBlueprintConfig.mockReturnValue(true)
    getCheckoutBlueprint.mockReturnValue({
      directory: '/test/path',
      scopeId: 'linked-project',
      scopeType: 'project',
      stackId: 'ST-checkout',
    })
    getDeployedStack.mockResolvedValue({
      resources: [{externalId: 'linked-project:linked-dataset', type: 'sanity.project.dataset'}],
    })

    mockApi({
      apiVersion: GRAPHQL_API_VERSION,
      method: 'delete',
      projectId,
      uri: `/apis/graphql/${dataset}/default`,
    }).reply(204)

    const {error, stderr, stdout} = await testCommand(Undeploy, [...flags, '--force'], {
      mocks: defaultMocks,
    })

    expect(error).toBeUndefined()
    expect(stderr).toContain(
      'Deleting the GraphQL API for dataset "' +
        dataset +
        '" in project "' +
        projectId +
        '" with tag "default".',
    )
    expect(stdout).toContain('GraphQL API deleted')
    expect(mockConfirm).not.toHaveBeenCalled()
  })

  test('requires a declared Studio to use a configured GraphQL API in Blueprint mode', async () => {
    hasBlueprintConfig.mockReturnValue(true)

    const {error} = await testCommand(Undeploy, ['--blueprints', '--api', 'ios', '--force'], {
      mocks: defaultMocks,
    })

    expect(error?.message).toContain('Rerun with `--no-blueprints`')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    expect(mockGetGraphQLAPIs).not.toHaveBeenCalled()
    expect(getCheckoutBlueprint).not.toHaveBeenCalled()
  })

  test('successfully undeploys GraphQL API with custom tag', async () => {
    mockConfirm.mockResolvedValueOnce(true)

    mockApi({
      apiVersion: GRAPHQL_API_VERSION,
      method: 'delete',
      projectId: 'test-project',
      uri: '/apis/graphql/production/beta',
    }).reply(204)

    const {stdout} = await testCommand(Undeploy, ['--tag', 'beta'], {mocks: defaultMocks})

    expect(mockConfirm).toHaveBeenCalledWith({
      default: false,
      message:
        'Delete the GraphQL API for dataset "production" in project test-project with tag "beta"?',
    })
    expect(stdout).toBe('GraphQL API deleted\n')
  })

  test('successfully undeploys with --dataset flag', async () => {
    mockConfirm.mockResolvedValueOnce(true)

    mockApi({
      apiVersion: GRAPHQL_API_VERSION,
      method: 'delete',
      projectId: 'test-project',
      uri: '/apis/graphql/staging/default',
    }).reply(204)

    const {stdout} = await testCommand(Undeploy, ['--dataset', 'staging'], {mocks: defaultMocks})

    expect(stdout).toBe('GraphQL API deleted\n')
  })

  test('successfully undeploys with all flags combined', async () => {
    mockConfirm.mockResolvedValue(true)

    mockApi({
      apiVersion: GRAPHQL_API_VERSION,
      method: 'delete',
      projectId: 'custom-project',
      uri: '/apis/graphql/staging/experimental',
    }).reply(204)

    const {stdout} = await testCommand(
      Undeploy,
      ['--project', 'custom-project', '--dataset', 'staging', '--tag', 'experimental'],
      {mocks: defaultMocks},
    )

    expect(stdout).toBe('GraphQL API deleted\n')
    expect(mockConfirm).toHaveBeenCalledWith({
      default: false,
      message:
        'Delete the GraphQL API for dataset "staging" in project custom-project with tag "experimental"?',
    })
  })

  test('successfully undeploys with --force flag (skips confirmation)', async () => {
    mockApi({
      apiVersion: GRAPHQL_API_VERSION,
      method: 'delete',
      projectId: 'test-project',
      uri: '/apis/graphql/production/default',
    }).reply(204)

    const {stderr, stdout} = await testCommand(Undeploy, ['--force'], {mocks: defaultMocks})

    expect(stderr).toContain(
      'Deleting the GraphQL API for dataset "production" in project "test-project" with tag "default".',
    )
    expect(stdout).toContain('GraphQL API deleted')
    expect(mockConfirm).not.toHaveBeenCalled()
  })

  test('cancels deletion when user declines confirmation', async () => {
    mockConfirm.mockResolvedValue(false)
    const {error, stdout} = await testCommand(Undeploy, [], {mocks: defaultMocks})
    expect(error?.oclif?.exit).toBe(exitCodes.USER_ABORT)
    expect(stdout).toContain('GraphQL API undeploy cancelled')
    expect(pendingMocks()).toHaveLength(0) // No API call should be made
  })

  test('requires --force before prompting in unattended mode', async () => {
    const {error} = await testCommand(Undeploy, [], {
      mocks: {...defaultMocks, isInteractive: false},
    })

    expect(error?.message).toContain('Missing required flag force')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    expect(mockConfirm).not.toHaveBeenCalled()
  })

  test.each([{modeFlags: []}, {modeFlags: ['--no-blueprints']}])(
    'undeploys with --api and $modeFlags',
    async ({modeFlags}) => {
      hasBlueprintConfig.mockReturnValue(true)
      mockConfirm.mockResolvedValue(true)

      mockGetGraphQLAPIs.mockResolvedValueOnce([
        {
          dataset: 'ios-dataset',
          id: 'ios',
          projectId: 'test-project',

          tag: 'mobile',
        },
      ])

      mockApi({
        apiVersion: GRAPHQL_API_VERSION,
        method: 'delete',
        projectId: 'test-project',
        uri: '/apis/graphql/ios-dataset/mobile',
      }).reply(204)

      const {stdout} = await testCommand(Undeploy, ['--api', 'ios', ...modeFlags], {
        mocks: defaultMocks,
      })

      expect(stdout).toBe('GraphQL API deleted\n')
      expect(mockGetGraphQLAPIs).toHaveBeenCalledWith(convertToSystemPath('/test/path'))
    },
  )

  test('warns when --api reads GraphQL APIs configured with `source`', async () => {
    mockConfirm.mockResolvedValue(true)
    mockGetGraphQLAPIs.mockResolvedValueOnce([
      {dataset: 'archive', id: 'archive', projectId: 'test-project', tag: 'archive'},
    ])
    mockApi({
      apiVersion: GRAPHQL_API_VERSION,
      method: 'delete',
      projectId: 'test-project',
      uri: '/apis/graphql/archive/archive',
    }).reply(204)

    const {stderr, stdout} = await testCommand(Undeploy, ['--api', 'archive'], {
      mocks: {
        ...defaultMocks,
        cliConfig: {
          ...defaultMocks.cliConfig,
          graphql: [{id: 'archive', source: 'archive', tag: 'archive', workspace: 'default'}],
        },
      },
    })

    expect(stdout).toBe('GraphQL API deleted\n')
    expect(stderr).toContain('The `source` option for GraphQL APIs is deprecated')
    expect(stderr).toContain('used by GraphQL API "archive"')
  })

  test('throws error when --api flag references non-existent API', async () => {
    mockGetGraphQLAPIs.mockResolvedValueOnce([
      {
        dataset: 'production',
        id: 'web',
        projectId: 'test-project',

        tag: 'default',
      },
    ])

    const {error} = await testCommand(Undeploy, ['--api', 'ios'], {mocks: defaultMocks})

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('GraphQL API "ios" not found')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('warns when both --api and --dataset are specified', async () => {
    mockConfirm.mockResolvedValue(true)

    mockGetGraphQLAPIs.mockResolvedValueOnce([
      {
        dataset: 'ios-dataset',
        id: 'ios',
        projectId: 'test-project',

        tag: 'default',
      },
    ])

    mockApi({
      apiVersion: GRAPHQL_API_VERSION,
      method: 'delete',
      projectId: 'test-project',
      uri: '/apis/graphql/staging/default',
    }).reply(204)

    const {stderr, stdout} = await testCommand(Undeploy, ['--api', 'ios', '--dataset', 'staging'], {
      mocks: defaultMocks,
    })

    expect(stdout).toBe('GraphQL API deleted\n')
    expect(stderr).toContain('Both --api and --dataset specified, using --dataset staging')
  })

  test('errors when both --api and --project are specified', async () => {
    const {error} = await testCommand(Undeploy, ['--api', 'ios', '--project', 'test-project'], {
      mocks: defaultMocks,
    })

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('cannot also be provided when using --api')
  })

  test('documents that --tag defaults to "default"', () => {
    expect(Undeploy.flags.tag.description).toContain('(defaults to "default")')
  })

  test.each(['beta', 'default'])(
    'uses explicit --tag %s over the API tag and warns',
    async (tag) => {
      mockConfirm.mockResolvedValue(true)

      mockGetGraphQLAPIs.mockResolvedValueOnce([
        {
          dataset: 'production',
          id: 'ios',
          projectId: 'test-project',

          tag: 'mobile',
        },
      ])

      mockApi({
        apiVersion: GRAPHQL_API_VERSION,
        method: 'delete',
        projectId: 'test-project',
        uri: `/apis/graphql/production/${tag}`,
      }).reply(204)

      const {stderr, stdout} = await testCommand(Undeploy, ['--api', 'ios', '--tag', tag], {
        mocks: defaultMocks,
      })

      expect(stdout).toBe('GraphQL API deleted\n')
      expect(stderr).toContain(`Both --api and --tag specified, using --tag ${tag}`)
    },
  )

  test('throws error when dataset is not defined and not in config', async () => {
    const {error} = await testCommand(Undeploy, ['--force'], {
      mocks: {
        ...defaultMocks,
        cliConfig: {api: {dataset: undefined, projectId: testProjectId}},
      },
    })

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain(
      'Dataset is required. Pass it with `--dataset <name>` or configure it in your project.',
    )
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
  })

  test('handles API deletion error', async () => {
    mockConfirm.mockResolvedValue(true)

    mockApi({
      apiVersion: GRAPHQL_API_VERSION,
      method: 'delete',
      projectId: 'test-project',
      uri: '/apis/graphql/production/default',
    }).reply(404, {message: 'GraphQL API not found'})

    const {error} = await testCommand(Undeploy, [], {mocks: defaultMocks})

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('GraphQL API deletion failed')
    expect(error?.message).toContain('GraphQL API not found')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('handles user cancelling confirmation prompt', async () => {
    mockConfirm.mockRejectedValue(Object.assign(new Error('SIGINT'), {name: 'ExitPromptError'}))

    const {error, stderr} = await testCommand(Undeploy, [], {mocks: defaultMocks})

    expect(error).toBeInstanceOf(Error)
    expect(error?.oclif?.exit).toBe(exitCodes.SIGINT)
    expect(stderr).toContain('Aborted by user')
  })

  test('propagates errors from getGraphQLAPIs when using --api flag', async () => {
    mockGetGraphQLAPIs.mockRejectedValueOnce(new Error('Config resolution failed'))

    const {error} = await testCommand(Undeploy, ['--api', 'ios'], {mocks: defaultMocks})

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toBe('Config resolution failed')
  })

  describe('outside project context', () => {
    const noProjectRootMocks = {
      cliConfigError: new ProjectRootNotFoundError('No project root found'),
      token: 'test-token',
    }

    test('works with --project and --dataset flags when no project root', async () => {
      mockConfirm.mockResolvedValueOnce(true)

      mockApi({
        apiVersion: GRAPHQL_API_VERSION,
        method: 'delete',
        projectId: 'flag-project',
        uri: '/apis/graphql/staging/default',
      }).reply(204)

      const {error, stdout} = await testCommand(
        Undeploy,
        ['--project', 'flag-project', '--dataset', 'staging'],
        {mocks: {...noProjectRootMocks, isInteractive: true}},
      )

      if (error) throw error
      expect(stdout).toBe('GraphQL API deleted\n')
    })

    test('errors when no project root with --project but no --dataset', async () => {
      const {error} = await testCommand(Undeploy, ['--project', 'flag-project', '--force'], {
        mocks: noProjectRootMocks,
      })

      expect(error).toBeInstanceOf(Error)
      expect(error?.message).toContain('Dataset is required')
      expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    })
  })
})
