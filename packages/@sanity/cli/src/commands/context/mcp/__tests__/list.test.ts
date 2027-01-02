import {testCommand} from '@sanity/cli-test'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {StackLinkReadError} from '../../../../util/stackLinkError.js'
import {ListMcpEndpointsCommand} from '../list.js'
import {mcpDoc, mcpEndpoint, withConfig} from './fixtures.js'

const {getCheckoutBlueprint, hasBlueprintConfig} = vi.hoisted(() => ({
  getCheckoutBlueprint: vi.fn(),
  hasBlueprintConfig: vi.fn(),
}))
vi.mock('../../../../util/checkoutBlueprint.js', () => ({getCheckoutBlueprint, hasBlueprintConfig}))

const mockList = vi.hoisted(() => vi.fn())
const mockGetGlobalCliClient = vi.hoisted(() => vi.fn())

vi.mock('@sanity/cli-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sanity/cli-core')>()
  return {...actual, getGlobalCliClient: mockGetGlobalCliClient}
})

describe('context mcp list', () => {
  beforeEach(() => {
    mockGetGlobalCliClient.mockResolvedValue({
      context: {fetch: () => mockList()},
      withConfig,
    })
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  test.each([
    {flags: ['--blueprints'], organizationId: 'org-linked', readsLink: true},
    {
      flags: ['--blueprints', '--organization', 'org-explicit'],
      organizationId: 'org-explicit',
      readsLink: false,
    },
    {flags: ['--no-blueprints'], organizationId: 'org-classic', readsLink: false},
  ])(
    'lists endpoints in $organizationId with $flags',
    async ({flags, organizationId, readsLink}) => {
      hasBlueprintConfig.mockReturnValue(true)
      getCheckoutBlueprint.mockReturnValue({
        directory: '/test/blueprints',
        scopeId: 'org-linked',
        scopeType: 'organization',
        stackId: 'ST-checkout',
      })
      mockList.mockResolvedValue([mcpDoc])

      const {error, stdout} = await testCommand(ListMcpEndpointsCommand, [...flags, '--json'], {
        mocks: {cliConfig: {app: {organizationId: 'org-classic'}}, isInteractive: false},
      })

      expect(error).toBeUndefined()
      expect(JSON.parse(stdout)).toEqual([mcpEndpoint])
      expect(getCheckoutBlueprint).toHaveBeenCalledTimes(Number(readsLink))
      expect(mockGetGlobalCliClient).toHaveBeenCalledWith(
        expect.objectContaining({context: {organizationId}}),
      )
    },
  )

  test('requires an explicit organization for a project-scoped Stack', async () => {
    hasBlueprintConfig.mockReturnValue(true)
    getCheckoutBlueprint.mockReturnValueOnce({
      directory: '/test/blueprints',
      scopeId: 'linked-project',
      scopeType: 'project',
      stackId: 'ST-checkout',
    })

    const {error} = await testCommand(ListMcpEndpointsCommand, ['--blueprints'], {
      mocks: {cliConfig: {app: {organizationId: 'org-classic'}}, isInteractive: true},
    })

    expect(error?.message).toContain('--organization')
    expect(error?.oclif?.exit).toBe(2)
    expect(mockList).not.toHaveBeenCalled()
  })

  test('reports an unreadable link before listing endpoints', async () => {
    hasBlueprintConfig.mockReturnValue(true)
    getCheckoutBlueprint.mockImplementationOnce(() => {
      throw new StackLinkReadError(
        {directory: process.cwd(), error: new SyntaxError('invalid link')},
        process.cwd(),
      )
    })

    const {error} = await testCommand(ListMcpEndpointsCommand, ['--blueprints'])

    expect(error?.message).toContain('contains invalid JSON')
    expect(error?.oclif?.exit).toBe(2)
    expect(mockList).not.toHaveBeenCalled()
  })

  test('prints each endpoint with its sources and connection URL', async () => {
    mockList.mockResolvedValue([mcpDoc])

    const {error, stdout} = await testCommand(ListMcpEndpointsCommand, [
      '--organization',
      'org-abc123',
    ])

    if (error) throw error
    expect(stdout).toContain('support')
    expect(stdout).toContain('kb-abc123, proj1.production')
    expect(stdout).toContain(mcpEndpoint.url)
    expect(mockGetGlobalCliClient).toHaveBeenCalledWith(
      expect.objectContaining({context: {organizationId: 'org-abc123'}}),
    )
  })

  test('outputs endpoints in the shape create and update return with --json', async () => {
    mockList.mockResolvedValue([mcpDoc])

    const {error, stdout} = await testCommand(ListMcpEndpointsCommand, [
      '--organization',
      'org-abc123',
      '--json',
    ])

    if (error) throw error
    expect(JSON.parse(stdout)).toEqual([mcpEndpoint])
  })

  test('says so when the organization has no endpoints', async () => {
    mockList.mockResolvedValue([])

    const {error, stdout} = await testCommand(ListMcpEndpointsCommand, [
      '--organization',
      'org-abc123',
    ])

    if (error) throw error
    expect(stdout).toBe('No MCP endpoints found\n')
  })

  test('lists no endpoints when the organization has no document store yet', async () => {
    mockList.mockRejectedValue(
      Object.assign(new Error('Dataset for id "org:org-abc123" not found'), {
        response: {
          body: {},
          headers: {},
          method: 'GET',
          statusCode: 404,
          url: 'https://api.sanity.io',
        },
        statusCode: 404,
      }),
    )

    const {error, stdout} = await testCommand(ListMcpEndpointsCommand, [
      '--organization',
      'org-abc123',
      '--json',
    ])

    if (error) throw error
    expect(JSON.parse(stdout)).toEqual([])
  })

  test('still errors when a 404 is not about the document store', async () => {
    mockList.mockRejectedValue(
      Object.assign(new Error('Organization not found'), {
        response: {
          body: {},
          headers: {},
          method: 'GET',
          statusCode: 404,
          url: 'https://api.sanity.io',
        },
        statusCode: 404,
      }),
    )

    const {error} = await testCommand(ListMcpEndpointsCommand, ['--organization', 'org-abc123'])

    expect(error?.message).toContain('Failed to list MCP endpoints: Organization not found')
  })

  test('requires --organization when unattended and none is configured', async () => {
    const {error} = await testCommand(ListMcpEndpointsCommand, [], {
      mocks: {isInteractive: false},
    })

    expect(error?.message).toContain('Organization ID is required')
    expect(error?.oclif?.exit).toBe(2)
    expect(mockList).not.toHaveBeenCalled()
  })

  test('errors when the API call fails', async () => {
    mockList.mockRejectedValue(new Error('Server error'))

    const {error} = await testCommand(ListMcpEndpointsCommand, ['--organization', 'org-abc123'])

    expect(error?.message).toContain('Failed to list MCP endpoints: Server error')
    expect(error?.oclif?.exit).toBe(1)
  })
})
