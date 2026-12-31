import {testCommand} from '@sanity/cli-test'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {httpError} from '../../../../../test/helpers/httpError.js'
import {StackLinkReadError} from '../../../../util/stackLinkError.js'
import {contextRoutes} from '../../__tests__/contextRoutes.js'
import {DeleteMcpEndpointCommand} from '../delete.js'
import {mcpDoc, withConfig} from './fixtures.js'

const {getCheckoutBlueprint, hasBlueprintConfig} = vi.hoisted(() => ({
  getCheckoutBlueprint: vi.fn(),
  hasBlueprintConfig: vi.fn(),
}))
vi.mock('../../../../util/checkoutBlueprint.js', () => ({getCheckoutBlueprint, hasBlueprintConfig}))

const mockDelete = vi.hoisted(() => vi.fn())
const mockGet = vi.hoisted(() => vi.fn())
const mockRequest = vi.hoisted(() => vi.fn())
const mockConfirm = vi.hoisted(() => vi.fn())
const mockSelect = vi.hoisted(() => vi.fn())
const mockGetGlobalCliClient = vi.hoisted(() => vi.fn())

vi.mock('@sanity/cli-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sanity/cli-core')>()
  return {...actual, getGlobalCliClient: mockGetGlobalCliClient}
})

vi.mock('@sanity/cli-core/ux', async () => {
  const actual = await vi.importActual<typeof import('@sanity/cli-core/ux')>('@sanity/cli-core/ux')
  return {...actual, confirm: mockConfirm, select: mockSelect}
})

const base = ['support', '--organization', 'org-abc123']

describe('context mcp delete', () => {
  beforeEach(() => {
    mockGetGlobalCliClient.mockResolvedValue({
      context: {
        fetch: mockGet,
        request: contextRoutes({
          'DELETE /organizations/{organizationId}/mcp/{mcpEndpoint}': ({params}) =>
            mockDelete({name: params?.mcpEndpoint, organizationId: params?.organizationId}),
        }),
      },
      request: mockRequest,
      withConfig,
    })
    mockGet.mockResolvedValue(mcpDoc)
    mockRequest.mockResolvedValue([])
    mockDelete.mockResolvedValue(undefined)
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
    'checks ownership and deletes in $organizationId with $flags',
    async ({flags, organizationId, readsLink}) => {
      hasBlueprintConfig.mockReturnValue(true)
      getCheckoutBlueprint.mockReturnValue({
        directory: '/test/blueprints',
        scopeId: 'org-linked',
        scopeType: 'organization',
        stackId: 'ST-checkout',
      })

      const {error} = await testCommand(DeleteMcpEndpointCommand, ['support', '--yes', ...flags], {
        mocks: {cliConfig: {app: {organizationId: 'org-classic'}}, isInteractive: false},
      })

      expect(error).toBeUndefined()
      expect(getCheckoutBlueprint).toHaveBeenCalledTimes(readsLink ? 1 : 0)
      expect(mockGet).toHaveBeenCalledWith(expect.any(String), {
        nameOrId: 'support',
        org: organizationId,
      })
      expect(mockRequest).toHaveBeenCalledWith(
        expect.objectContaining({
          headers: {'x-sanity-scope-id': organizationId, 'x-sanity-scope-type': 'organization'},
          url: '/blueprints/resources/search',
        }),
      )
      expect(mockConfirm).not.toHaveBeenCalled()
      expect(mockDelete).toHaveBeenCalledWith({name: 'support', organizationId})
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

    const {error} = await testCommand(
      DeleteMcpEndpointCommand,
      ['support', '--blueprints', '--yes'],
      {
        mocks: {cliConfig: {app: {organizationId: 'org-classic'}}, isInteractive: true},
      },
    )

    expect(error?.message).toBe(
      'Organization ID is required. Provide it with the --organization flag.',
    )
    expect(mockGet).not.toHaveBeenCalled()
    expect(mockDelete).not.toHaveBeenCalled()
  })

  test('reports an unreadable link before looking up the endpoint', async () => {
    hasBlueprintConfig.mockReturnValue(true)
    getCheckoutBlueprint.mockImplementationOnce(() => {
      throw new StackLinkReadError(
        {directory: process.cwd(), error: new SyntaxError('invalid link')},
        process.cwd(),
      )
    })

    const {error} = await testCommand(DeleteMcpEndpointCommand, [
      'support',
      '--blueprints',
      '--yes',
    ])

    expect(error?.message).toContain('contains invalid JSON')
    expect(error?.message).toContain('--organization')
    expect(mockGet).not.toHaveBeenCalled()
    expect(mockDelete).not.toHaveBeenCalled()
  })

  test('deletes the endpoint after confirmation', async () => {
    mockConfirm.mockResolvedValue(true)

    const {error, stdout} = await testCommand(DeleteMcpEndpointCommand, base, {
      mocks: {isInteractive: true},
    })

    if (error) throw error
    expect(mockConfirm).toHaveBeenCalledWith(
      expect.objectContaining({message: expect.stringContaining('Delete MCP endpoint "support"?')}),
    )
    expect(mockDelete).toHaveBeenCalledWith({name: 'support', organizationId: 'org-abc123'})
    expect(stdout).toContain('MCP endpoint deleted')
  })

  test('keeps the endpoint when confirmation is declined', async () => {
    mockConfirm.mockResolvedValue(false)

    const {error, stdout} = await testCommand(DeleteMcpEndpointCommand, base, {
      mocks: {isInteractive: true},
    })

    expect(stdout).toContain('MCP endpoint not deleted')
    expect(error?.oclif?.exit).toBe(3)
    expect(mockDelete).not.toHaveBeenCalled()
  })

  test('deletes without asking with --yes', async () => {
    const {error} = await testCommand(DeleteMcpEndpointCommand, [...base, '--yes'])

    if (error) throw error
    expect(mockConfirm).not.toHaveBeenCalled()
    expect(mockDelete).toHaveBeenCalledWith({name: 'support', organizationId: 'org-abc123'})
  })

  test('requires --yes when unattended', async () => {
    const {error} = await testCommand(DeleteMcpEndpointCommand, base, {
      mocks: {isInteractive: false},
    })

    expect(error?.message).toContain('Pass `--yes` to delete the MCP endpoint')
    expect(error?.oclif?.exit).toBe(2)
    expect(mockDelete).not.toHaveBeenCalled()
  })

  test('refuses an endpoint a blueprint manages, naming its stack', async () => {
    mockRequest
      .mockResolvedValueOnce([{stackId: 'ST-1'}])
      .mockResolvedValueOnce({name: 'production'})

    const {error} = await testCommand(DeleteMcpEndpointCommand, [...base, '--yes'])

    expect(error?.message).toContain(
      'The blueprint stack "production" manages MCP endpoint "support"',
    )
    expect(error?.message).toContain('the next deploy would recreate it')
    expect(error?.message).not.toContain('deletionPolicy')
    expect(error?.oclif?.exit).toBe(2)
    expect(mockDelete).not.toHaveBeenCalled()
  })

  test('refuses a blueprint-managed endpoint addressed by its ID', async () => {
    mockRequest.mockRejectedValueOnce(httpError(403, 'Managed', {errorCode: 'RESOURCE_MANAGED'}))

    const {error} = await testCommand(DeleteMcpEndpointCommand, [
      'mcpabc123',
      '--organization',
      'org-abc123',
      '--yes',
    ])

    expect(error?.message).toContain('A blueprint manages MCP endpoint "mcpabc123"')
    expect(mockGet).toHaveBeenCalledWith(expect.any(String), {
      nameOrId: 'mcpabc123',
      org: 'org-abc123',
    })
    expect(mockRequest).toHaveBeenCalledWith(
      expect.objectContaining({query: {id: 'mcpabc123', type: 'sanity.context.mcp'}}),
    )
    expect(mockDelete).not.toHaveBeenCalled()
  })

  test('refuses a blueprint-managed endpoint before asking for confirmation', async () => {
    mockRequest.mockResolvedValueOnce([{stackId: 'ST-1'}]).mockRejectedValueOnce(httpError(500))

    const {error} = await testCommand(DeleteMcpEndpointCommand, base, {
      mocks: {isInteractive: true},
    })

    expect(error?.message).toContain('A blueprint manages MCP endpoint "support"')
    expect(mockConfirm).not.toHaveBeenCalled()
    expect(mockDelete).not.toHaveBeenCalled()
  })

  test('errors when the API call fails', async () => {
    mockDelete.mockRejectedValue(new Error('Server error'))

    const {error} = await testCommand(DeleteMcpEndpointCommand, [...base, '--yes'])

    expect(error?.message).toContain('Failed to delete MCP endpoint: Server error')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('errors when looking up the endpoint fails', async () => {
    mockGet.mockRejectedValue(new Error('Store unavailable'))

    const {error} = await testCommand(DeleteMcpEndpointCommand, [...base, '--yes'])

    expect(error?.message).toContain('Failed to get MCP endpoint: Store unavailable')
    expect(error?.oclif?.exit).toBe(1)
    expect(mockDelete).not.toHaveBeenCalled()
  })

  test('errors when the endpoint disappears before the delete', async () => {
    mockDelete.mockRejectedValue(httpError(404))

    const {error} = await testCommand(DeleteMcpEndpointCommand, [...base, '--yes'])

    expect(error?.message).toContain('MCP endpoint "support" not found')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('fails with not found before asking for confirmation', async () => {
    mockGet.mockResolvedValue(null)

    const {error} = await testCommand(DeleteMcpEndpointCommand, base, {
      mocks: {isInteractive: true},
    })

    expect(error?.message).toContain('MCP endpoint "support" not found')
    expect(error?.oclif?.exit).toBe(1)
    expect(mockConfirm).not.toHaveBeenCalled()
    expect(mockDelete).not.toHaveBeenCalled()
  })

  test('offers the organization picker with --yes in an interactive terminal', async () => {
    mockRequest.mockResolvedValueOnce([{id: 'org-abc123', name: 'Acme', slug: null}])
    mockSelect.mockResolvedValue('org-abc123')

    const {error} = await testCommand(DeleteMcpEndpointCommand, ['support', '--yes'], {
      mocks: {isInteractive: true},
    })

    if (error) throw error
    expect(mockSelect).toHaveBeenCalledWith(
      expect.objectContaining({message: 'Select organization:'}),
    )
    expect(mockDelete).toHaveBeenCalledWith({name: 'support', organizationId: 'org-abc123'})
  })

  test('rejects a blank name', async () => {
    const {error} = await testCommand(DeleteMcpEndpointCommand, [
      ' ',
      '--organization',
      'org-abc123',
      '--yes',
    ])

    expect(error?.message).toContain('The MCP endpoint name cannot be empty')
    expect(mockDelete).not.toHaveBeenCalled()
  })
})
