import {testCommand} from '@sanity/cli-test'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {StackLinkReadError} from '../../../../util/stackLinkError.js'
import {GetMcpEndpointCommand} from '../get.js'
import {mcpDoc, mcpEndpoint, withConfig} from './fixtures.js'

const {getCheckoutBlueprint, hasBlueprintConfig} = vi.hoisted(() => ({
  getCheckoutBlueprint: vi.fn(),
  hasBlueprintConfig: vi.fn(),
}))
vi.mock('../../../../util/checkoutBlueprint.js', () => ({getCheckoutBlueprint, hasBlueprintConfig}))

const mockGet = vi.hoisted(() => vi.fn())
const mockGetGlobalCliClient = vi.hoisted(() => vi.fn())

vi.mock('@sanity/cli-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sanity/cli-core')>()
  return {...actual, getGlobalCliClient: mockGetGlobalCliClient}
})

describe('context mcp get', () => {
  beforeEach(() => {
    mockGetGlobalCliClient.mockResolvedValue({context: {fetch: mockGet}, withConfig})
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
    mockGet.mockResolvedValue(mcpDoc)

    const {error, stdout} = await testCommand(
      GetMcpEndpointCommand,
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
    expect(JSON.parse(stdout)).toEqual(mcpEndpoint)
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

    const {error} = await testCommand(GetMcpEndpointCommand, ['support', '--blueprints'], {
      mocks: {cliConfig: {app: {organizationId: 'org-classic'}}, isInteractive: true},
    })

    expect(error?.message).toBe(
      'Organization ID is required. Provide it with the --organization flag.',
    )
    expect(mockGet).not.toHaveBeenCalled()
  })

  test('reports an unreadable Stack link before looking up the endpoint', async () => {
    hasBlueprintConfig.mockReturnValue(true)
    getCheckoutBlueprint.mockImplementationOnce(() => {
      throw new StackLinkReadError(
        {directory: process.cwd(), error: new SyntaxError('invalid link')},
        process.cwd(),
      )
    })

    const {error} = await testCommand(GetMcpEndpointCommand, ['support', '--blueprints'])

    expect(error?.message).toContain('contains invalid JSON')
    expect(error?.message).toContain('--organization')
    expect(mockGet).not.toHaveBeenCalled()
  })

  test('prints the endpoint with its URL, sources and dataset settings', async () => {
    mockGet.mockResolvedValue(mcpDoc)

    const {error, stdout} = await testCommand(GetMcpEndpointCommand, [
      'support',
      '--organization',
      'org-abc123',
    ])

    if (error) throw error
    expect(stdout).toBe(
      [
        '  ID:              mcpabc123',
        '  Name:            support',
        '  Title:           Support',
        `  URL:             ${mcpEndpoint.url}`,
        '  Knowledge bases: kb-abc123',
        '  Dataset:         proj1.production',
        '  Workspace:       default',
        '  Perspective:     drafts',
        '  Semantic search: off',
        '  Instructions:    Answer support questions.',
        '  GROQ filter:     _type == "product"',
        '',
      ].join('\n'),
    )
    expect(mockGet).toHaveBeenCalledWith(
      '*[_type == "sanity.context.mcp" && organizationId == $org && (name == $nameOrId || publicId == $nameOrId)][0]',
      {nameOrId: 'support', org: 'org-abc123'},
    )
  })

  test('leaves out dataset settings when the endpoint has no dataset', async () => {
    mockGet.mockResolvedValue({
      ...mcpDoc,
      groqFilter: null,
      instructions: null,
      sources: [{id: 'kb-abc123', type: 'knowledge-base'}],
    })

    const {error, stdout} = await testCommand(GetMcpEndpointCommand, [
      'support',
      '--organization',
      'org-abc123',
    ])

    if (error) throw error
    expect(stdout).toContain('Dataset:         -')
    expect(stdout).not.toContain('Workspace')
    expect(stdout).toContain('Instructions:    -')
  })

  test('shows semantic search turned on', async () => {
    mockGet.mockResolvedValue({
      ...mcpDoc,
      sources: [{...mcpDoc.sources[1], semanticSearch: true}],
    })

    const {error, stdout} = await testCommand(GetMcpEndpointCommand, [
      'support',
      '--organization',
      'org-abc123',
    ])

    if (error) throw error
    expect(stdout).toContain('Semantic search: on')
    expect(stdout).toContain('Knowledge bases: -')
  })

  test('outputs the endpoint in the shape create and update return with --json', async () => {
    mockGet.mockResolvedValue(mcpDoc)

    const {error, stdout} = await testCommand(GetMcpEndpointCommand, [
      'support',
      '--organization',
      'org-abc123',
      '--json',
    ])

    if (error) throw error
    expect(JSON.parse(stdout)).toEqual(mcpEndpoint)
  })

  test('errors when no endpoint has that name', async () => {
    mockGet.mockResolvedValue(null)

    const {error} = await testCommand(GetMcpEndpointCommand, [
      'missing',
      '--organization',
      'org-abc123',
    ])

    expect(error?.message).toContain('MCP endpoint "missing" not found')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('errors when the API call fails', async () => {
    mockGet.mockRejectedValue(new Error('Server error'))

    const {error} = await testCommand(GetMcpEndpointCommand, [
      'support',
      '--organization',
      'org-abc123',
    ])

    expect(error?.message).toContain('Failed to get MCP endpoint: Server error')
    expect(error?.oclif?.exit).toBe(1)
  })
})
