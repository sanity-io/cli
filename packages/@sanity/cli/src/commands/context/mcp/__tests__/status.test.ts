import {testCommand} from '@sanity/cli-test'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {httpError} from '../../../../../test/helpers/httpError.js'
import {StackLinkReadError} from '../../../../util/stackLinkError.js'
import {contextRoutes} from '../../__tests__/contextRoutes.js'
import {McpEndpointStatusCommand} from '../status.js'
import {mcpDoc, withConfig} from './fixtures.js'

const {getCheckoutBlueprint, hasBlueprintConfig} = vi.hoisted(() => ({
  getCheckoutBlueprint: vi.fn(),
  hasBlueprintConfig: vi.fn(),
}))
vi.mock('../../../../util/checkoutBlueprint.js', () => ({getCheckoutBlueprint, hasBlueprintConfig}))

const mockStatus = vi.hoisted(() => vi.fn())
const mockGet = vi.hoisted(() => vi.fn())
const mockGetGlobalCliClient = vi.hoisted(() => vi.fn())

vi.mock('@sanity/cli-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sanity/cli-core')>()
  return {...actual, getGlobalCliClient: mockGetGlobalCliClient}
})

const base = ['support', '--organization', 'org-abc123']

const status = {
  checks: {
    knowledgeBases: {
      denied: [],
      error: 'Knowledge base kb-def456 has not been built.',
      missing: [],
      ok: false,
      resolved: ['kb-abc123', 'kb-def456'],
      unbuilt: ['kb-def456'],
    },
    schema: {documentTypes: 12, ok: true, perspective: 'drafts'},
    semanticSearch: {
      active: false,
      inactiveReason: 'turnedOff',
      ok: true,
      status: null,
      withinUsageLimit: null,
    },
    studio: null,
  },
  requiredOk: false,
}

const passingStatus = {
  checks: {
    knowledgeBases: {ok: true, resolved: ['kb-abc123']},
    schema: {documentTypes: 3, ok: true, perspective: 'published'},
    semanticSearch: {
      active: true,
      inactiveReason: null,
      ok: true,
      status: 'ready',
      withinUsageLimit: true,
    },
    studio: {
      availableWorkspaces: [{name: 'default', title: 'Default'}],
      ok: true,
      workspace: 'default',
      workspaceAutoSelected: true,
      workspaceTitle: 'Default',
    },
  },
  requiredOk: true,
}

describe('context mcp status', () => {
  beforeEach(() => {
    mockGetGlobalCliClient.mockResolvedValue({
      context: {
        fetch: mockGet,
        request: contextRoutes({
          'GET /organizations/{organizationId}/mcp/{mcpEndpoint}/status': ({params}) =>
            mockStatus({name: params?.mcpEndpoint, organizationId: params?.organizationId}),
        }),
      },
      withConfig,
    })
    mockGet.mockResolvedValue(mcpDoc)
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  test.each([
    {flags: ['--blueprints'], hasConfig: true, organizationId: 'org-linked', readsLink: true},
    {
      flags: ['--blueprints', '--organization', 'org-explicit'],
      hasConfig: true,
      organizationId: 'org-explicit',
      readsLink: false,
    },
    {flags: ['--no-blueprints'], hasConfig: true, organizationId: 'org-classic', readsLink: false},
    {flags: [], hasConfig: false, organizationId: 'org-classic', readsLink: false},
  ])('uses $organizationId with $flags', async ({flags, hasConfig, organizationId, readsLink}) => {
    hasBlueprintConfig.mockReturnValue(hasConfig)
    getCheckoutBlueprint.mockReturnValue({
      directory: '/test/blueprints',
      scopeId: 'org-linked',
      scopeType: 'organization',
      stackId: 'ST-checkout',
    })
    mockStatus.mockResolvedValue(passingStatus)

    const {error, stdout} = await testCommand(
      McpEndpointStatusCommand,
      ['support', '--json', ...flags],
      {
        mocks: {cliConfig: {app: {organizationId: 'org-classic'}}, isInteractive: false},
      },
    )

    expect(error).toBeUndefined()
    expect(getCheckoutBlueprint).toHaveBeenCalledTimes(readsLink ? 1 : 0)
    expect(mockGet).toHaveBeenCalledWith(expect.any(String), {
      nameOrId: 'support',
      org: organizationId,
    })
    expect(JSON.parse(stdout)).toEqual(passingStatus)
    expect(mockStatus).toHaveBeenCalledWith({name: 'support', organizationId})
  })

  test.each([
    {
      link: {
        directory: '/test/blueprints',
        scopeId: 'linked-project',
        scopeType: 'project',
        stackId: 'ST-checkout',
      },
      scope: 'a project-scoped Stack',
    },
    {link: undefined, scope: 'no link'},
  ])('requires an explicit organization for $scope in Blueprints mode', async ({link}) => {
    hasBlueprintConfig.mockReturnValue(true)
    getCheckoutBlueprint.mockReturnValueOnce(link)

    const {error} = await testCommand(McpEndpointStatusCommand, ['support', '--blueprints'], {
      mocks: {cliConfig: {app: {organizationId: 'org-classic'}}, isInteractive: true},
    })

    expect(error?.message).toBe(
      'Organization ID is required. Provide it with the --organization flag.',
    )
    expect(mockGet).not.toHaveBeenCalled()
    expect(mockStatus).not.toHaveBeenCalled()
  })

  test('reports an unreadable Stack link before looking up the endpoint', async () => {
    hasBlueprintConfig.mockReturnValue(true)
    getCheckoutBlueprint.mockImplementationOnce(() => {
      throw new StackLinkReadError(
        {directory: process.cwd(), error: new SyntaxError('invalid link')},
        process.cwd(),
      )
    })

    const {error} = await testCommand(McpEndpointStatusCommand, ['support', '--blueprints'])

    expect(error?.message).toContain('contains invalid JSON')
    expect(error?.message).toContain('--organization')
    expect(mockGet).not.toHaveBeenCalled()
    expect(mockStatus).not.toHaveBeenCalled()
  })

  test('prints each check, with "-" for checks that do not apply, and exits 1 when not ready', async () => {
    mockStatus.mockResolvedValue(status)

    const {error, stdout} = await testCommand(McpEndpointStatusCommand, base)

    expect(error?.oclif?.exit).toBe(1)
    expect(stdout).toBe(
      [
        '  Studio:          -',
        '  Schema:          ok (12 document types, drafts perspective)',
        '  Knowledge bases: failed: Knowledge base kb-def456 has not been built.',
        '  Semantic search: inactive (turned off)',
        '  Ready:           no',
        '',
      ].join('\n'),
    )
    expect(mockStatus).toHaveBeenCalledWith({name: 'support', organizationId: 'org-abc123'})
  })

  test('describes passing checks and exits 0', async () => {
    mockStatus.mockResolvedValue(passingStatus)

    const {error, stdout} = await testCommand(McpEndpointStatusCommand, base)

    if (error) throw error
    expect(stdout).toBe(
      [
        '  Studio:          ok (workspace "default")',
        '  Schema:          ok (3 document types, published perspective)',
        '  Knowledge bases: ok (kb-abc123)',
        '  Semantic search: active',
        '  Ready:           yes',
        '',
      ].join('\n'),
    )
  })

  test.each([
    [{error: 'Embeddings index unavailable.', ok: false}, 'failed: Embeddings index unavailable.'],
    [
      {active: false, inactiveReason: null, ok: true, status: null, withinUsageLimit: null},
      'inactive',
    ],
  ])(
    'describes semantic search %#, which never fails the check',
    async (semanticSearch, expected) => {
      mockStatus.mockResolvedValue({
        ...passingStatus,
        checks: {...passingStatus.checks, semanticSearch},
      })

      const {error, stdout} = await testCommand(McpEndpointStatusCommand, base)

      if (error) throw error
      expect(stdout).toContain(`Semantic search: ${expected}\n`)
    },
  )

  test('outputs the status as JSON with --json, still exiting 1 when not ready', async () => {
    const previousExitCode = process.exitCode
    mockStatus.mockResolvedValue(status)

    try {
      const {stdout} = await testCommand(McpEndpointStatusCommand, [...base, '--json'])

      expect(JSON.parse(stdout)).toEqual(status)
      expect(process.exitCode).toBe(1)
    } finally {
      process.exitCode = previousExitCode
    }
  })

  test('errors when no endpoint has that name or ID', async () => {
    mockGet.mockResolvedValue(null)

    const {error} = await testCommand(McpEndpointStatusCommand, base)

    expect(error?.message).toContain('MCP endpoint "support" not found')
    expect(error?.oclif?.exit).toBe(1)
    expect(mockStatus).not.toHaveBeenCalled()
  })

  test('errors when looking up the endpoint fails', async () => {
    mockGet.mockRejectedValue(new Error('Store unavailable'))

    const {error} = await testCommand(McpEndpointStatusCommand, base)

    expect(error?.message).toContain('Failed to get MCP endpoint: Store unavailable')
    expect(error?.oclif?.exit).toBe(1)
    expect(mockStatus).not.toHaveBeenCalled()
  })

  test('errors when the endpoint disappears before the check', async () => {
    mockStatus.mockRejectedValue(httpError(404))

    const {error} = await testCommand(McpEndpointStatusCommand, base)

    expect(error?.message).toContain('MCP endpoint "support" not found')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('checks an endpoint addressed by its ID under its name', async () => {
    mockStatus.mockResolvedValue(passingStatus)

    const {error} = await testCommand(McpEndpointStatusCommand, [
      'mcpabc123',
      '--organization',
      'org-abc123',
    ])

    if (error) throw error
    expect(mockStatus).toHaveBeenCalledWith({name: 'support', organizationId: 'org-abc123'})
  })

  test('errors when the API call fails', async () => {
    mockStatus.mockRejectedValue(new Error('Server error'))

    const {error} = await testCommand(McpEndpointStatusCommand, base)

    expect(error?.message).toContain('Failed to check MCP endpoint: Server error')
  })
})
