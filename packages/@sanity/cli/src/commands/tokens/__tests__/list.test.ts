import {mockApi, testCommand} from '@sanity/cli-test'
import {cleanAll, pendingMocks} from 'nock'
import stringWidth from 'string-width'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {TOKENS_API_VERSION} from '../../../actions/tokens/constants.js'
import {StackLinkReadError} from '../../../util/stackLinkError.js'
import {TokensListCommand} from '../list.js'

const {getCheckoutBlueprint, hasBlueprintConfig, promptForProject} = vi.hoisted(() => ({
  getCheckoutBlueprint: vi.fn(),
  hasBlueprintConfig: vi.fn(),
  promptForProject: vi.fn(),
}))
vi.mock('../../../prompts/promptForProject.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../prompts/promptForProject.js')>()
  return {promptForProject: promptForProject.mockImplementation(actual.promptForProject)}
})
vi.mock('../../../util/checkoutBlueprint.js', () => ({getCheckoutBlueprint, hasBlueprintConfig}))
vi.mock('../../../services/blueprints.js', () => ({
  getDeployedStack: async () => ({
    resources: [{externalId: 'linked-project:production', type: 'sanity.project.dataset'}],
  }),
}))

const testProjectId = 'test-project'

const defaultMocks = {
  cliConfig: {api: {projectId: testProjectId}},
  projectRoot: {
    directory: '/test/path',
    path: '/test/path/sanity.config.ts',
    type: 'studio' as const,
  },
  token: 'test-token',
}

const mockRobots = [
  {
    createdAt: '2023-01-01T00:00:00Z',
    expiresAt: '2030-06-15T00:00:00Z',
    id: 'robot-1',
    label: 'Production API',
    memberships: [
      {
        lastSeenAt: '2023-12-01T00:00:00Z',
        resourceId: testProjectId,
        resourceType: 'project',
        resourceUserId: 'user-1',
        roleNames: ['admin', 'editor'],
      },
    ],
    tokenId: 'robot-1-active-token',
  },
  {
    createdAt: '2023-02-01T00:00:00Z',
    id: 'robot-2',
    label: 'Development API',
    memberships: [
      {
        lastSeenAt: null,
        resourceId: testProjectId,
        resourceType: 'project',
        resourceUserId: 'user-2',
        roleNames: ['viewer'],
      },
    ],
    tokenId: 'robot-2-active-token',
  },
  {
    createdAt: '2023-03-01T00:00:00Z',
    id: 'robot-3',
    label: 'Analytics Token',
    memberships: [
      {
        lastSeenAt: '2023-11-15T00:00:00Z',
        resourceId: testProjectId,
        resourceType: 'project',
        resourceUserId: 'user-3',
        roleNames: [],
      },
    ],
    tokenId: 'robot-3-active-token',
  },
]

function robotsPage(robots: unknown[]) {
  return {data: robots, nextCursor: null}
}

describe('#tokens:list', () => {
  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllEnvs()
    Reflect.deleteProperty(process.stdout, 'columns')
    const pending = pendingMocks()
    cleanAll()
    expect(pending, 'pending mocks').toEqual([])
  })

  test.each([
    {
      args: ['--blueprints'],
      resourceId: 'linked-project',
      resourceType: 'project',
      scopeType: 'project',
    },
    {
      args: ['--blueprints'],
      resourceId: 'linked-organization',
      resourceType: 'organization',
      scopeType: 'organization',
    },
    {
      args: ['--blueprints'],
      environmentProject: 'environment-project',
      resourceId: 'environment-project',
      resourceType: 'project',
      scopeType: 'organization',
    },
    {
      args: ['--blueprints', '--project', 'explicit-project'],
      resourceId: 'explicit-project',
      resourceType: 'project',
      scopeType: 'organization',
    },
    {
      args: ['--blueprints', '--organization', 'explicit-organization'],
      environmentProject: 'environment-project',
      resourceId: 'explicit-organization',
      resourceType: 'organization',
      scopeType: 'project',
    },
    {
      args: ['--no-blueprints'],
      resourceId: testProjectId,
      resourceType: 'project',
      scopeType: 'organization',
    },
  ])(
    'lists $resourceId tokens with a $scopeType Stack and $args',
    async ({args, environmentProject, resourceId, resourceType, scopeType}) => {
      vi.stubEnv('SANITY_CLI_PROJECT_ID', environmentProject)
      hasBlueprintConfig.mockReturnValue(true)
      getCheckoutBlueprint.mockReturnValue({
        directory: '/test/path',
        scopeId: `linked-${scopeType}`,
        scopeType,
        stackId: 'ST-checkout',
      })
      mockApi({
        apiVersion: TOKENS_API_VERSION,
        ...(resourceType === 'organization'
          ? {query: {includeChildren: 'true', limit: '500'}}
          : {}),
        uri: `/access/${resourceType}/${resourceId}/robots`,
      }).reply(200, robotsPage([]))

      const {error, stdout} = await testCommand(TokensListCommand, args, {mocks: defaultMocks})

      expect(error).toBeUndefined()
      expect(stdout).toBe(`No API tokens found for this ${resourceType}.\n`)
    },
  )

  test('prompts for a Classic project when no direct or configured target is available', async () => {
    vi.stubEnv('SANITY_CLI_PROJECT_ID', undefined)
    promptForProject.mockResolvedValueOnce('selected-project')
    mockApi({
      apiVersion: TOKENS_API_VERSION,
      uri: '/access/project/selected-project/robots',
    }).reply(200, robotsPage([]))

    const {error, stdout} = await testCommand(TokensListCommand, [], {
      mocks: {...defaultMocks, cliConfig: {}, isInteractive: true},
    })

    expect(error).toBeUndefined()
    expect(stdout).toBe('No API tokens found for this project.\n')
    expect(promptForProject).toHaveBeenCalledExactlyOnceWith({
      requiredPermissions: [{grant: 'read', permission: 'sanity.project.tokens'}],
    })
  })

  test('reports an unreadable Stack link with explicit scope options', async () => {
    hasBlueprintConfig.mockReturnValue(true)
    getCheckoutBlueprint.mockImplementationOnce(() => {
      throw new StackLinkReadError(
        {directory: process.cwd(), error: new SyntaxError('Invalid link')},
        process.cwd(),
      )
    })

    const {error} = await testCommand(TokensListCommand, ['--blueprints'], {mocks: defaultMocks})

    expect(error?.message).toContain('contains invalid JSON')
    expect(error?.message).toContain('`--project <id>` or `--organization <id>`')
  })

  test('displays tokens in table format by default', async () => {
    mockApi({
      apiVersion: TOKENS_API_VERSION,
      uri: `/access/project/${testProjectId}/robots`,
    }).reply(200, robotsPage(mockRobots))

    const {stdout} = await testCommand(TokensListCommand, [], {mocks: defaultMocks})

    expect(stdout).toContain('Found 3 API tokens')
    expect(stdout).toContain('Label')
    expect(stdout).toContain('ID')
    expect(stdout).toContain('Roles')
    expect(stdout).toContain('Expires')
    expect(stdout).toContain('Production API')
    expect(stdout).toContain('robot-1')
    expect(stdout).toContain('admin, editor')
    expect(stdout).toContain('2030-06-15')
    expect(stdout).toContain('Development API')
    expect(stdout).toContain('robot-2')
    expect(stdout).toContain('viewer')
    expect(stdout).toContain('Analytics Token')
    expect(stdout).toContain('robot-3')
    expect(stdout).toContain('No roles')
    expect(stdout).toContain('Never')
  })

  test('displays robots as JSON when requested', async () => {
    mockApi({
      apiVersion: TOKENS_API_VERSION,
      uri: `/access/project/${testProjectId}/robots`,
    }).reply(200, robotsPage(mockRobots))

    const {stdout} = await testCommand(TokensListCommand, ['--json'], {mocks: defaultMocks})

    const parsed = JSON.parse(stdout)
    expect(parsed).toEqual(mockRobots)
  })

  test('excludes robots managed by an organization', async () => {
    const orgManagedRobot = {
      createdAt: '2023-04-01T00:00:00Z',
      id: 'robot-org',
      label: 'Org Managed Token',
      managedBy: {resourceId: 'org-1', resourceType: 'organization'},
      memberships: [
        {
          resourceId: testProjectId,
          resourceType: 'project',
          roleNames: ['viewer'],
        },
      ],
      tokenId: 'robot-org-active-token',
    }
    const projectManagedRobot = {
      ...mockRobots[0],
      managedBy: {resourceId: testProjectId, resourceType: 'project'},
    }

    mockApi({
      apiVersion: TOKENS_API_VERSION,
      uri: `/access/project/${testProjectId}/robots`,
    }).reply(200, robotsPage([orgManagedRobot, projectManagedRobot, mockRobots[1]]))

    const {stdout} = await testCommand(TokensListCommand, [], {mocks: defaultMocks})

    expect(stdout).toContain('Found 2 API tokens')
    expect(stdout).toContain('Production API')
    expect(stdout).toContain('Development API')
    expect(stdout).not.toContain('Org Managed Token')
  })

  test('handles empty tokens list', async () => {
    mockApi({
      apiVersion: TOKENS_API_VERSION,
      uri: `/access/project/${testProjectId}/robots`,
    }).reply(200, robotsPage([]))

    const {stdout} = await testCommand(TokensListCommand, [], {mocks: defaultMocks})

    expect(stdout).toBe('No API tokens found for this project.\n')
  })

  test('displays an error if the API request fails', async () => {
    mockApi({
      apiVersion: TOKENS_API_VERSION,
      uri: `/access/project/${testProjectId}/robots`,
    }).reply(500, {message: 'Internal Server Error'})

    const {error} = await testCommand(TokensListCommand, [], {mocks: defaultMocks})

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('Token list retrieval failed')
    expect(error?.message).toContain('Internal Server Error')
  })

  test('handles network errors gracefully', async () => {
    mockApi({
      apiVersion: TOKENS_API_VERSION,
      uri: `/access/project/${testProjectId}/robots`,
    }).replyWithError(new Error('Network Error'))

    const {error} = await testCommand(TokensListCommand, [], {mocks: defaultMocks})

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('Token list retrieval failed')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('throws error when no project ID is found', async () => {
    const {error} = await testCommand(TokensListCommand, [], {
      mocks: {
        ...defaultMocks,
        cliConfig: {api: {projectId: undefined}},
      },
    })

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('Unable to determine project ID')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('throws error when project ID is null', async () => {
    const {error} = await testCommand(TokensListCommand, [], {
      mocks: {
        ...defaultMocks,
        cliConfig: {api: {projectId: undefined}},
      },
    })

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('Unable to determine project ID')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('throws error when project ID is empty string', async () => {
    const {error} = await testCommand(TokensListCommand, [], {
      mocks: {
        ...defaultMocks,
        cliConfig: {api: {projectId: ''}},
      },
    })

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('Unable to determine project ID')
  })

  test('handles 404 error gracefully', async () => {
    mockApi({
      apiVersion: TOKENS_API_VERSION,
      uri: `/access/project/${testProjectId}/robots`,
    }).reply(404, {message: 'Project not found'})

    const {error} = await testCommand(TokensListCommand, [], {mocks: defaultMocks})

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('Token list retrieval failed')
    expect(error?.message).toContain('Project not found')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('handles 403 forbidden error', async () => {
    mockApi({
      apiVersion: TOKENS_API_VERSION,
      uri: `/access/project/${testProjectId}/robots`,
    }).reply(403, {message: 'Forbidden'})

    const {error} = await testCommand(TokensListCommand, [], {mocks: defaultMocks})

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('Token list retrieval failed')
    expect(error?.message).toContain('Forbidden')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('displays single token correctly', async () => {
    mockApi({
      apiVersion: TOKENS_API_VERSION,
      uri: `/access/project/${testProjectId}/robots`,
    }).reply(200, robotsPage([mockRobots[0]]))

    const {stdout} = await testCommand(TokensListCommand, [], {mocks: defaultMocks})

    expect(stdout).toContain('Found 1 API tokens')
    expect(stdout).toContain('Production API')
    expect(stdout).toContain('robot-1')
    expect(stdout).toContain('admin, editor')
  })

  test('handles tokens with special characters in labels', async () => {
    const specialRobot = {
      createdAt: '2023-01-01T00:00:00Z',
      id: 'robot-special',
      label: 'API Token (Test & Dev)',
      memberships: [
        {
          resourceId: testProjectId,
          resourceType: 'project',
          resourceUserId: 'user-special',
          roleNames: ['viewer'],
        },
      ],
      tokenId: 'robot-special-active-token',
    }

    mockApi({
      apiVersion: TOKENS_API_VERSION,
      uri: `/access/project/${testProjectId}/robots`,
    }).reply(200, robotsPage([specialRobot]))

    const {stdout} = await testCommand(TokensListCommand, [], {mocks: defaultMocks})

    expect(stdout).toContain('API Token (Test & Dev)')
    expect(stdout).toContain('robot-special')
    expect(stdout).toContain('viewer')
  })

  test('shows creator IDs and short descriptions in the table', async () => {
    Object.defineProperty(process.stdout, 'columns', {configurable: true, value: 200})
    const robots = [
      {
        ...mockRobots[0],
        createdBy: {id: 'deleted-user', type: 'user'},
        description: 'Build  the\nsite',
      },
      {...mockRobots[1], createdBy: {id: 'robot-ci', type: 'robot'}, description: 'a'.repeat(500)},
      {...mockRobots[2], createdBy: {id: null, type: 'service'}},
      {...mockRobots[2], id: 'robot-legacy', label: 'Legacy'},
    ]
    mockApi({apiVersion: TOKENS_API_VERSION, uri: `/access/project/${testProjectId}/robots`}).reply(
      200,
      robotsPage(robots),
    )

    const {error, stdout} = await testCommand(TokensListCommand, [], {mocks: defaultMocks})

    expect(error).toBeUndefined()
    expect(stdout).toContain('Description')
    expect(stdout).toContain('Created by')
    expect(stdout).toContain('user:deleted-user')
    expect(stdout).toContain('robot:robot-ci')
    expect(stdout).toContain('service')
    expect(stdout).toMatch(/Legacy[^\n]*│\s+-\s+│\s+-\s+│/)
    expect(stdout).toContain('Build the site')
    expect(stdout).toContain(`${'a'.repeat(59)}…`)
    expect(stdout).not.toContain('a'.repeat(60))
  })

  test('preserves the full description and metadata in JSON', async () => {
    const robot = {
      ...mockRobots[0],
      createdBy: {id: 'user-1', type: 'user'},
      description: ` Build  the site\n${'a'.repeat(480)} `,
      lastSeenAt: '2026-01-01T00:00:00Z',
      tokenPrefix: 'sk_example',
    }
    mockApi({apiVersion: TOKENS_API_VERSION, uri: `/access/project/${testProjectId}/robots`}).reply(
      200,
      robotsPage([robot]),
    )

    const {error, stdout} = await testCommand(TokensListCommand, ['--json'], {mocks: defaultMocks})

    expect(error).toBeUndefined()
    expect(JSON.parse(stdout)).toEqual([robot])
  })

  test('wraps long labels without truncating them', async () => {
    Object.defineProperty(process.stdout, 'columns', {configurable: true, value: 90})
    const longLabelRobot = {
      createdAt: '2023-01-01T00:00:00Z',
      id: 'robot-long',
      label:
        'This is a very long token label that should be wrapped because it exceeds the maximum length',
      memberships: [
        {
          resourceId: testProjectId,
          resourceType: 'project',
          resourceUserId: 'user-long',
          roleNames: ['viewer'],
        },
      ],
      tokenId: 'robot-long-active-token',
    }

    mockApi({
      apiVersion: TOKENS_API_VERSION,
      uri: `/access/project/${testProjectId}/robots`,
    }).reply(200, robotsPage([longLabelRobot]))

    const {stdout} = await testCommand(TokensListCommand, [], {mocks: defaultMocks})

    expect(stdout).toContain('This is a very')
    expect(stdout).toContain('maximum')
    expect(stdout).toContain('length')
    expect(stdout).not.toContain('...')
    for (const line of stdout.trim().split('\n')) {
      expect(stringWidth(line)).toBeLessThanOrEqual(90)
    }
  })

  test('wraps long roles without truncating them', async () => {
    Object.defineProperty(process.stdout, 'columns', {configurable: true, value: 90})
    const longRolesRobot = {
      createdAt: '2023-01-01T00:00:00Z',
      id: 'robot-roles',
      label: 'Multi Role Token',
      memberships: [
        {
          resourceId: testProjectId,
          resourceType: 'project',
          resourceUserId: 'user-roles',
          roleNames: ['administrator', 'editor', 'viewer', 'contributor'],
        },
      ],
      tokenId: 'robot-roles-active-token',
    }

    mockApi({
      apiVersion: TOKENS_API_VERSION,
      uri: `/access/project/${testProjectId}/robots`,
    }).reply(200, robotsPage([longRolesRobot]))

    const {stdout} = await testCommand(TokensListCommand, [], {mocks: defaultMocks})

    expect(stdout).toContain('Multi Role')
    expect(stdout).toContain('Token')
    expect(stdout).toContain('administrator')
    expect(stdout).toContain('editor')
    expect(stdout).toContain('viewer')
    expect(stdout).toContain('contributor')
    expect(stdout).not.toContain('...')
  })
  describe('organization scope', () => {
    const orgToken = {
      ...mockRobots[0],
      managedBy: {resourceId: 'org-1', resourceType: 'organization'},
      memberships: [
        {
          resourceId: 'org-1',
          resourceType: 'organization',
          roleNames: ['knowledge-base-viewer-robot', 'blueprints-deployer-robot'],
        },
        {resourceId: 'abc123', resourceType: 'project', roleNames: ['viewer']},
      ],
    }

    test('shows organization access despite a configured project', async () => {
      Object.defineProperty(process.stdout, 'columns', {configurable: true, value: 200})
      mockApi({
        apiVersion: TOKENS_API_VERSION,
        query: {includeChildren: 'true', limit: '500'},
        uri: '/access/organization/org-1/robots',
      }).reply(200, robotsPage([orgToken]))
      const {error, stdout} = await testCommand(TokensListCommand, ['--organization', 'org-1'], {
        mocks: defaultMocks,
      })
      expect(error).toBeUndefined()
      expect(stdout).toContain('Access')
      expect(stdout).toContain('Context: Viewer')
      expect(stdout).toContain('Blueprints')
      expect(stdout).toContain('project:abc123: viewer')
      expect(stdout).toContain('2030-06-15')
    })

    test('returns org tokens as JSON without requiring project configuration', async () => {
      mockApi({
        apiVersion: TOKENS_API_VERSION,
        query: {includeChildren: 'true', limit: '500'},
        uri: '/access/organization/org-1/robots',
      }).reply(
        200,
        robotsPage([
          orgToken,
          {...mockRobots[1], managedBy: {resourceId: testProjectId, resourceType: 'project'}},
        ]),
      )
      const {error, stdout} = await testCommand(
        TokensListCommand,
        ['--organization', 'org-1', '--json'],
        {mocks: {...defaultMocks, cliConfig: {}}},
      )
      expect(error).toBeUndefined()
      expect(JSON.parse(stdout)).toEqual([orgToken])
    })

    test.each([false, true])('handles an empty org list (JSON: %s)', async (json) => {
      mockApi({
        apiVersion: TOKENS_API_VERSION,
        query: {includeChildren: 'true', limit: '500'},
        uri: '/access/organization/org-1/robots',
      }).reply(200, robotsPage([]))
      const {error, stdout} = await testCommand(
        TokensListCommand,
        ['--organization', 'org-1', ...(json ? ['--json'] : [])],
        {mocks: defaultMocks},
      )
      expect(error).toBeUndefined()
      expect(stdout).toBe(json ? '[]\n' : 'No API tokens found for this organization.\n')
    })

    test('reports org list failure without falling back to the project', async () => {
      mockApi({
        apiVersion: TOKENS_API_VERSION,
        query: {includeChildren: 'true', limit: '500'},
        uri: '/access/organization/org-1/robots',
      }).reply(403, {message: 'Organization request failed'})
      const {error} = await testCommand(TokensListCommand, ['--organization', 'org-1'], {
        mocks: defaultMocks,
      })
      expect(error?.message).toContain('Organization request failed')
      expect(error?.oclif?.exit).toBe(1)
    })

    test('rejects conflicting scope flags', async () => {
      const {error} = await testCommand(
        TokensListCommand,
        ['--organization', 'org-1', '--project', 'abc123'],
        {mocks: defaultMocks},
      )
      expect(error?.message).toContain('cannot also be provided')
      expect(error?.oclif?.exit).toBe(2)
    })

    test('does not infer organization scope from configuration', async () => {
      mockApi({
        apiVersion: TOKENS_API_VERSION,
        uri: `/access/project/${testProjectId}/robots`,
      }).reply(200, robotsPage([]))
      const {error, stdout} = await testCommand(TokensListCommand, [], {
        mocks: {
          ...defaultMocks,
          cliConfig: {...defaultMocks.cliConfig, app: {organizationId: 'org-1'}},
        },
      })
      expect(error).toBeUndefined()
      expect(stdout).toContain('this project')
    })
  })
})
