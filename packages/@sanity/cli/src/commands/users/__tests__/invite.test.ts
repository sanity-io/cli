import {exitCodes} from '@sanity/cli-core/ExitCodes'
import {input, select} from '@sanity/cli-core/ux'
import {mockApi, testCommand} from '@sanity/cli-test'
import {cleanAll, pendingMocks} from 'nock'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {PROJECTS_API_VERSION} from '../../../services/projects.js'
import {UsersInviteCommand} from '../invite.js'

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

vi.mock('@sanity/cli-core/ux', async () => {
  const actual = await vi.importActual<typeof import('@sanity/cli-core/ux')>('@sanity/cli-core/ux')
  return {
    ...actual,
    input: vi.fn(),
    select: vi.fn(),
  }
})

const testProjectId = 'test-project'

const defaultMocks = {
  cliConfig: {api: {projectId: testProjectId}},
  isInteractive: true,
  projectRoot: {
    directory: '/test/path',
    path: '/test/path/sanity.config.ts',
    type: 'studio' as const,
  },
  token: 'test-token',
}

const mockRoles = [
  {
    appliesToRobots: false,
    appliesToUsers: true,
    description: 'Full access to project',
    grants: {},
    isCustom: false,
    name: 'administrator',
    projectId: testProjectId,
    title: 'Administrator',
  },
  {
    appliesToRobots: false,
    appliesToUsers: true,
    description: 'Can edit content and publish',
    grants: {},
    isCustom: false,
    name: 'developer',
    projectId: testProjectId,
    title: 'Developer',
  },
  {
    appliesToRobots: false,
    appliesToUsers: true,
    description: 'Read-only access',
    grants: {},
    isCustom: false,
    name: 'viewer',
    projectId: testProjectId,
    title: 'Viewer',
  },
  {
    appliesToRobots: true,
    appliesToUsers: false,
    description: 'For API tokens',
    grants: {},
    isCustom: false,
    name: 'robot',
    projectId: testProjectId,
    title: 'Robot',
  },
]

describe('#invite', () => {
  afterEach(() => {
    vi.clearAllMocks()
    const pending = pendingMocks()
    cleanAll()
    expect(pending, 'pending mocks').toEqual([])
  })

  test.each([
    {flags: ['--blueprints'], projectId: 'linked-project'},
    {flags: ['--blueprints', '--project', 'explicit-project'], projectId: 'explicit-project'},
    {flags: ['--no-blueprints'], projectId: testProjectId},
  ])(
    'looks up roles and sends the invite to $projectId with $flags',
    async ({flags, projectId}) => {
      hasBlueprintConfig.mockReturnValue(true)
      getCheckoutBlueprint.mockReturnValue({
        directory: '/test/path',
        scopeId: 'linked-project',
        scopeType: 'project',
        stackId: 'ST-checkout',
      })
      mockApi({
        apiVersion: PROJECTS_API_VERSION,
        uri: `/projects/${projectId}/roles`,
      }).reply(200, mockRoles)
      mockApi({
        apiVersion: PROJECTS_API_VERSION,
        method: 'post',
        uri: `/invitations/project/${projectId}`,
      }).reply(200, {})

      const {error, stdout} = await testCommand(
        UsersInviteCommand,
        ['test@example.com', '--role', 'developer', ...flags],
        {mocks: {...defaultMocks, isInteractive: false}},
      )

      expect(error).toBeUndefined()
      expect(stdout).toContain('Invitation sent to test@example.com')
    },
  )

  test('invites user with email and role provided via flags', async () => {
    mockApi({
      apiVersion: PROJECTS_API_VERSION,
      uri: `/projects/${testProjectId}/roles`,
    }).reply(200, mockRoles)

    mockApi({
      apiVersion: PROJECTS_API_VERSION,
      method: 'post',
      uri: `/invitations/project/${testProjectId}`,
    }).reply(200, {})

    const {stdout} = await testCommand(
      UsersInviteCommand,
      ['test@example.com', '--role', 'developer'],
      {mocks: defaultMocks},
    )

    expect(stdout).toContain('Invitation sent to test@example.com')
  })

  test('requires email and role in unattended mode', async () => {
    const missingBoth = await testCommand(UsersInviteCommand, [], {
      mocks: {
        ...defaultMocks,
        cliConfig: {api: {projectId: undefined}},
        isInteractive: false,
      },
    })
    expect(missingBoth.error?.message).toContain('Missing required flag role')
    expect(missingBoth.error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)

    const missingEmail = await testCommand(UsersInviteCommand, ['--role', 'developer'], {
      mocks: {...defaultMocks, isInteractive: false},
    })
    expect(missingEmail.error?.message).toContain('<email>')
    expect(missingEmail.error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)

    const missingRole = await testCommand(UsersInviteCommand, ['test@example.com'], {
      mocks: {...defaultMocks, isInteractive: false},
    })
    expect(missingRole.error?.message).toContain('Missing required flag role')
    expect(missingRole.error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    expect(input).not.toHaveBeenCalled()
    expect(select).not.toHaveBeenCalled()
  })

  test('uses provided values without prompting in unattended mode', async () => {
    mockApi({
      apiVersion: PROJECTS_API_VERSION,
      uri: `/projects/${testProjectId}/roles`,
    }).reply(200, mockRoles)

    mockApi({
      apiVersion: PROJECTS_API_VERSION,
      method: 'post',
      uri: `/invitations/project/${testProjectId}`,
    }).reply(200, function (_, requestBody) {
      expect(requestBody).toEqual({email: 'test@example.com', role: 'developer'})
      return {}
    })

    const {error, stdout} = await testCommand(
      UsersInviteCommand,
      [' test@example.com ', '--role', 'developer'],
      {mocks: {...defaultMocks, isInteractive: false}},
    )

    if (error) throw error
    expect(stdout).toContain('Invitation sent to test@example.com')
    expect(input).not.toHaveBeenCalled()
    expect(select).not.toHaveBeenCalled()
  })

  test('validates an email argument before fetching roles', async () => {
    const {error} = await testCommand(UsersInviteCommand, ['not-an-email', '--role', 'developer'], {
      mocks: defaultMocks,
    })

    expect(error?.message).toContain('valid email address')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
  })

  test('invites user with email provided via args and role as flag', async () => {
    mockApi({
      apiVersion: PROJECTS_API_VERSION,
      uri: `/projects/${testProjectId}/roles`,
    }).reply(200, mockRoles)

    mockApi({
      apiVersion: PROJECTS_API_VERSION,
      method: 'post',
      uri: `/invitations/project/${testProjectId}`,
    }).reply(200, {})

    const {stdout} = await testCommand(
      UsersInviteCommand,
      ['user@example.com', '--role', 'administrator'],
      {mocks: defaultMocks},
    )

    expect(stdout).toContain('Invitation sent to user@example.com')
  })

  test('exits when role is not found', async () => {
    mockApi({
      apiVersion: PROJECTS_API_VERSION,
      uri: `/projects/${testProjectId}/roles`,
    }).reply(200, mockRoles)

    const {error} = await testCommand(
      UsersInviteCommand,
      ['test@example.com', '--role', 'invalid-role'],
      {mocks: defaultMocks},
    )

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('Role name "invalid-role" not found')
    expect(error?.message).toContain('Available roles:')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
  })

  test('exits when project ID is not found', async () => {
    const {error} = await testCommand(
      UsersInviteCommand,
      ['test@example.com', '--role', 'developer'],
      {
        mocks: {
          ...defaultMocks,
          cliConfig: {api: {projectId: undefined}},
        },
      },
    )

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('Unable to determine project ID')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('handles 402 quota error', async () => {
    mockApi({
      apiVersion: PROJECTS_API_VERSION,
      uri: `/projects/${testProjectId}/roles`,
    }).reply(200, mockRoles)

    mockApi({
      apiVersion: PROJECTS_API_VERSION,
      method: 'post',
      uri: `/invitations/project/${testProjectId}`,
    }).reply(402, {message: 'Payment required'})

    const {error} = await testCommand(
      UsersInviteCommand,
      ['test@example.com', '--role', 'developer'],
      {mocks: defaultMocks},
    )

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain(
      'Project is already at user quota, add billing details to the project in order to allow overage charges.',
    )
    expect(error?.oclif?.exit).toBe(1)
  })

  test('handles API errors during invitation', async () => {
    mockApi({
      apiVersion: PROJECTS_API_VERSION,
      uri: `/projects/${testProjectId}/roles`,
    }).reply(200, mockRoles)

    mockApi({
      apiVersion: PROJECTS_API_VERSION,
      method: 'post',
      uri: `/invitations/project/${testProjectId}`,
    }).reply(500, {message: 'Internal server error'})

    const {error} = await testCommand(
      UsersInviteCommand,
      ['test@example.com', '--role', 'developer'],
      {mocks: defaultMocks},
    )

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('Error inviting user')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('handles API errors when fetching roles', async () => {
    mockApi({
      apiVersion: PROJECTS_API_VERSION,
      uri: `/projects/${testProjectId}/roles`,
    }).reply(500, {message: 'Internal server error'})

    const {error} = await testCommand(
      UsersInviteCommand,
      ['test@example.com', '--role', 'developer'],
      {mocks: defaultMocks},
    )

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('Error fetching roles')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('exits when trying to assign role that does not apply to users', async () => {
    mockApi({
      apiVersion: PROJECTS_API_VERSION,
      uri: `/projects/${testProjectId}/roles`,
    }).reply(200, mockRoles)

    const {error} = await testCommand(
      UsersInviteCommand,
      [
        'test@example.com',
        '--role',
        'robot', // This role does not apply to users
      ],
      {mocks: defaultMocks},
    )

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('Role name "robot" not found')
    expect(error?.message).toContain('Available roles:')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
  })

  test('role names are case insensitive', async () => {
    mockApi({
      apiVersion: PROJECTS_API_VERSION,
      uri: `/projects/${testProjectId}/roles`,
    }).reply(200, mockRoles)

    mockApi({
      apiVersion: PROJECTS_API_VERSION,
      method: 'post',
      uri: `/invitations/project/${testProjectId}`,
    }).reply(200, {})

    const {stdout} = await testCommand(
      UsersInviteCommand,
      [
        'test@example.com',
        '--role',
        'DEVELOPER', // Uppercase should work
      ],
      {mocks: defaultMocks},
    )

    expect(stdout).toContain('Invitation sent to test@example.com')
  })

  test('prompts for email when not provided as argument', async () => {
    vi.mocked(input).mockResolvedValueOnce('prompted@example.com')

    mockApi({
      apiVersion: PROJECTS_API_VERSION,
      uri: `/projects/${testProjectId}/roles`,
    }).reply(200, mockRoles)

    mockApi({
      apiVersion: PROJECTS_API_VERSION,
      method: 'post',
      uri: `/invitations/project/${testProjectId}`,
    }).reply(200, {})

    const {stdout} = await testCommand(UsersInviteCommand, ['--role', 'developer'], {
      mocks: defaultMocks,
    })

    expect(input).toHaveBeenCalledWith({
      message: 'Email to invite:',
      transformer: expect.any(Function),
      validate: expect.any(Function),
    })
    expect(stdout).toContain('Invitation sent to prompted@example.com')
  })

  test('prompts for role when not provided as flag', async () => {
    vi.mocked(select).mockResolvedValueOnce('administrator')

    mockApi({
      apiVersion: PROJECTS_API_VERSION,
      uri: `/projects/${testProjectId}/roles`,
    }).reply(200, mockRoles)

    mockApi({
      apiVersion: PROJECTS_API_VERSION,
      method: 'post',
      uri: `/invitations/project/${testProjectId}`,
    }).reply(200, {})

    const {stdout} = await testCommand(UsersInviteCommand, ['prompted@example.com'], {
      mocks: defaultMocks,
    })

    expect(select).toHaveBeenCalledWith({
      choices: [
        {
          name: 'Administrator (Full access to project)',
          value: 'administrator',
        },
        {
          name: 'Developer (Can edit content and publish)',
          value: 'developer',
        },
        {
          name: 'Viewer (Read-only access)',
          value: 'viewer',
        },
      ],
      message: 'Which role should the user have?',
    })
    expect(stdout).toContain('Invitation sent to prompted@example.com')
  })

  test('prompts for both email and role when neither is provided', async () => {
    vi.mocked(input).mockResolvedValueOnce('interactive@example.com')
    vi.mocked(select).mockResolvedValueOnce('viewer')

    mockApi({
      apiVersion: PROJECTS_API_VERSION,
      uri: `/projects/${testProjectId}/roles`,
    }).reply(200, mockRoles)

    mockApi({
      apiVersion: PROJECTS_API_VERSION,
      method: 'post',
      uri: `/invitations/project/${testProjectId}`,
    }).reply(200, {})

    const {stdout} = await testCommand(UsersInviteCommand, [], {mocks: defaultMocks})

    expect(input).toHaveBeenCalledWith({
      message: 'Email to invite:',
      transformer: expect.any(Function),
      validate: expect.any(Function),
    })
    expect(select).toHaveBeenCalledWith({
      choices: [
        {
          name: 'Administrator (Full access to project)',
          value: 'administrator',
        },
        {
          name: 'Developer (Can edit content and publish)',
          value: 'developer',
        },
        {
          name: 'Viewer (Read-only access)',
          value: 'viewer',
        },
      ],
      message: 'Which role should the user have?',
    })
    expect(stdout).toContain('Invitation sent to interactive@example.com')
  })
})
