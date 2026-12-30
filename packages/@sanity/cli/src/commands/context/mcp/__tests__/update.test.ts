import {testCommand} from '@sanity/cli-test'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {httpError} from '../../../../../test/helpers/httpError.js'
import {parseArguments} from '../../../../util/parseArguments.js'
import {StackLinkReadError} from '../../../../util/stackLinkError.js'
import {contextRoutes} from '../../__tests__/contextRoutes.js'
import {UpdateMcpEndpointCommand} from '../update.js'
import {mcpDoc, mcpEndpoint, withConfig} from './fixtures.js'

const {getCheckoutBlueprint, hasBlueprintConfig} = vi.hoisted(() => ({
  getCheckoutBlueprint: vi.fn(),
  hasBlueprintConfig: vi.fn(),
}))
vi.mock('../../../../util/checkoutBlueprint.js', () => ({getCheckoutBlueprint, hasBlueprintConfig}))

const mockEdit = vi.hoisted(() => vi.fn())
const mockGet = vi.hoisted(() => vi.fn())
const mockContextRequest = vi.hoisted(() => vi.fn())
const mockRequest = vi.hoisted(() => vi.fn())
const mockGetGlobalCliClient = vi.hoisted(() => vi.fn())
const getDeployedStack = vi.hoisted(() => vi.fn())

vi.mock('../../../../services/blueprints.js', () => ({getDeployedStack}))
vi.mock('../../../../services/projects.js', () => ({projectExists: async () => false}))

vi.mock('@sanity/cli-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sanity/cli-core')>()
  return {...actual, getGlobalCliClient: mockGetGlobalCliClient}
})

vi.mock('@sanity/cli-core/ux', async () => {
  const actual = await vi.importActual<typeof import('@sanity/cli-core/ux')>('@sanity/cli-core/ux')
  return {
    ...actual,
    spinner: vi.fn().mockReturnValue({
      fail: vi.fn(),
      start: vi.fn().mockReturnThis(),
      succeed: vi.fn(),
    }),
  }
})

const base = ['support', '--organization', 'org-abc123']

describe('context mcp update', () => {
  beforeEach(() => {
    mockContextRequest.mockImplementation(
      contextRoutes({
        'PATCH /organizations/{organizationId}/mcp/{mcpEndpoint}': ({body, params}) =>
          mockEdit({...body, name: params?.mcpEndpoint}),
      }),
    )
    mockGetGlobalCliClient.mockResolvedValue({
      context: {
        fetch: mockGet,
        request: mockContextRequest,
      },
      request: mockRequest,
      withConfig,
    })
    mockGet.mockResolvedValue(mcpDoc)
    mockRequest.mockResolvedValue([])
    mockEdit.mockResolvedValue(mcpEndpoint)
  })

  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllEnvs()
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
    'checks ownership and updates in $organizationId with $flags',
    async ({flags, organizationId, readsLink}) => {
      hasBlueprintConfig.mockReturnValue(true)
      getCheckoutBlueprint.mockReturnValue({
        directory: '/test/blueprints',
        scopeId: 'org-linked',
        scopeType: 'organization',
        stackId: 'ST-checkout',
      })

      const {error} = await testCommand(
        UpdateMcpEndpointCommand,
        ['support', '--title', 'Updated', ...flags],
        {mocks: {cliConfig: {app: {organizationId: 'org-classic'}}, isInteractive: false}},
      )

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
      expect(mockContextRequest).toHaveBeenCalledWith(
        'PATCH /organizations/{organizationId}/mcp/{mcpEndpoint}',
        expect.objectContaining({params: {mcpEndpoint: 'support', organizationId}}),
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

    const {error} = await testCommand(
      UpdateMcpEndpointCommand,
      ['support', '--blueprints', '--title', 'Updated'],
      {mocks: {cliConfig: {app: {organizationId: 'org-classic'}}, isInteractive: true}},
    )

    expect(error?.message).toBe(
      'Organization ID is required. Provide it with the --organization flag.',
    )
    expect(mockGet).not.toHaveBeenCalled()
    expect(mockEdit).not.toHaveBeenCalled()
  })

  test('reports an unreadable link before looking up the endpoint', async () => {
    hasBlueprintConfig.mockReturnValue(true)
    getCheckoutBlueprint.mockImplementationOnce(() => {
      throw new StackLinkReadError(
        {directory: process.cwd(), error: new SyntaxError('invalid link')},
        process.cwd(),
      )
    })

    const {error} = await testCommand(UpdateMcpEndpointCommand, [
      'support',
      '--blueprints',
      '--title',
      'Updated',
    ])

    expect(error?.message).toContain('contains invalid JSON')
    expect(error?.message).toContain('--organization')
    expect(mockGet).not.toHaveBeenCalled()
    expect(mockEdit).not.toHaveBeenCalled()
  })

  test('requires an explicit dataset project in Blueprints mode even with a Studio project', async () => {
    hasBlueprintConfig.mockReturnValue(true)

    const {error} = await testCommand(
      UpdateMcpEndpointCommand,
      [...base, '--blueprints', '--dataset', 'staging'],
      {mocks: {cliConfig: {api: {projectId: 'studio-project'}}, isInteractive: false}},
    )

    expect(error?.message).toBe('Pass `--project` with `--dataset` in Blueprints mode.')
    expect(mockGet).not.toHaveBeenCalled()
    expect(mockEdit).not.toHaveBeenCalled()
  })

  test('uses the environment project for an explicitly requested dataset source', async () => {
    vi.stubEnv('SANITY_CLI_PROJECT_ID', 'environment-project')
    hasBlueprintConfig.mockReturnValue(true)

    const {error} = await testCommand(
      UpdateMcpEndpointCommand,
      [...base, '--blueprints', '--dataset', 'staging'],
      {mocks: {isInteractive: false}},
    )

    expect(error).toBeUndefined()
    expect(mockEdit).toHaveBeenCalledWith(
      expect.objectContaining({
        sources: expect.arrayContaining([{id: 'environment-project.staging', type: 'dataset'}]),
      }),
    )
    expect(getCheckoutBlueprint).not.toHaveBeenCalled()
  })

  test.each(['explicit-project', 'marketing'])(
    'uses dataset project %s in Blueprints mode',
    async (project) => {
      hasBlueprintConfig.mockReturnValue(true)
      getCheckoutBlueprint.mockReturnValueOnce({
        scopeId: 'org-linked',
        scopeType: 'organization',
        stackId: 'ST-checkout',
      })
      getDeployedStack.mockResolvedValueOnce({
        resources: [{externalId: 'explicit-project', name: 'marketing', type: 'sanity.project'}],
      })

      const {error} = await testCommand(
        UpdateMcpEndpointCommand,
        [...base, '--blueprints', '--project', project, '--dataset', 'staging'],
        {mocks: {cliConfig: {api: {projectId: 'studio-project'}}, isInteractive: false}},
      )

      expect(error).toBeUndefined()
      expect(mockEdit).toHaveBeenCalledWith(
        expect.objectContaining({
          sources: expect.arrayContaining([
            expect.objectContaining({id: 'explicit-project.staging', type: 'dataset'}),
          ]),
        }),
      )
    },
  )

  test('stops before patching a dataset source when the project resource cannot be resolved', async () => {
    hasBlueprintConfig.mockReturnValue(true)
    getCheckoutBlueprint.mockReturnValueOnce({
      scopeId: 'org-linked',
      scopeType: 'organization',
      stackId: 'ST-checkout',
    })
    getDeployedStack.mockRejectedValueOnce(new Error('Stack unavailable'))

    const {error} = await testCommand(UpdateMcpEndpointCommand, [
      ...base,
      '--blueprints',
      '--project',
      'project1',
      '--dataset',
      'staging',
    ])

    expect(error?.message).toContain('Could not read Stack ST-checkout')
    expect(mockEdit).not.toHaveBeenCalled()
  })

  test('sends only the fields passed, and clears instructions and GROQ filter with ""', async () => {
    const {error, stdout} = await testCommand(UpdateMcpEndpointCommand, [
      ...base,
      '--title',
      ' Customer support ',
      '--instructions',
      '',
      '--groq-filter',
      '',
    ])

    if (error) throw error
    expect(mockEdit).toHaveBeenCalledWith({
      groqFilter: null,
      instructions: null,
      name: 'support',
      title: 'Customer support',
    })
    expect(stdout).toContain(`URL:             ${mcpEndpoint.url}`)
  })

  test('adds and removes knowledge bases, keeping the dataset and its settings', async () => {
    const {error} = await testCommand(UpdateMcpEndpointCommand, [
      ...base,
      '--add-knowledge-base',
      'kb-def456',
      '--remove-knowledge-base',
      'kb-abc123',
    ])

    if (error) throw error
    expect(mockEdit).toHaveBeenCalledWith({
      name: 'support',
      sources: [{id: 'kb-def456', type: 'knowledge-base'}, mcpDoc.sources[1]],
    })
  })

  test('notes knowledge bases that are already added or not there, without failing', async () => {
    const {error, stderr} = await testCommand(UpdateMcpEndpointCommand, [
      ...base,
      '--add-knowledge-base',
      'kb-abc123',
      '--remove-knowledge-base',
      'kb-missing',
    ])

    if (error) throw error
    expect(stderr).toContain('Knowledge base "kb-abc123" is already a source')
    expect(stderr).toContain('Knowledge base "kb-missing" is not a source')
    expect(mockEdit).toHaveBeenCalledWith({name: 'support', sources: mcpDoc.sources})
  })

  test('adds a knowledge base passed twice once, without a note', async () => {
    const {error, stderr} = await testCommand(UpdateMcpEndpointCommand, [
      ...base,
      '--add-knowledge-base',
      'kb-def456',
      '--add-knowledge-base',
      'kb-def456',
    ])

    if (error) throw error
    expect(stderr).not.toContain('already a source')
    expect(mockEdit).toHaveBeenCalledWith({
      name: 'support',
      sources: [mcpDoc.sources[0], {id: 'kb-def456', type: 'knowledge-base'}, mcpDoc.sources[1]],
    })
  })

  test('adds a dataset to an endpoint that has none', async () => {
    mockGet.mockResolvedValue({...mcpDoc, sources: [{id: 'kb-abc123', type: 'knowledge-base'}]})

    const {error} = await testCommand(UpdateMcpEndpointCommand, [
      ...base,
      '--project',
      'proj2',
      '--dataset',
      'staging',
    ])

    if (error) throw error
    expect(mockEdit).toHaveBeenCalledWith({
      name: 'support',
      sources: [
        {id: 'kb-abc123', type: 'knowledge-base'},
        {id: 'proj2.staging', type: 'dataset'},
      ],
    })
  })

  test('notes --no-dataset on an endpoint without a dataset', async () => {
    mockGet.mockResolvedValue({...mcpDoc, sources: [{id: 'kb-abc123', type: 'knowledge-base'}]})

    const {error, stderr} = await testCommand(UpdateMcpEndpointCommand, [...base, '--no-dataset'])

    if (error) throw error
    expect(stderr).toContain('The endpoint has no dataset')
  })

  test('starts a different dataset from the settings passed alongside it', async () => {
    const {error} = await testCommand(UpdateMcpEndpointCommand, [
      ...base,
      '--project',
      'proj2',
      '--dataset',
      'staging',
      '--perspective',
      'raw',
    ])

    if (error) throw error
    expect(mockEdit).toHaveBeenCalledWith({
      name: 'support',
      sources: [
        {id: 'kb-abc123', type: 'knowledge-base'},
        {id: 'proj2.staging', perspective: 'raw', type: 'dataset'},
      ],
    })
  })

  test('takes the dataset project from the CLI configuration', async () => {
    const {error} = await testCommand(UpdateMcpEndpointCommand, [...base, '--dataset', 'staging'], {
      mocks: {cliConfig: {api: {projectId: 'proj-config'}}},
    })

    if (error) throw error
    expect(mockEdit).toHaveBeenCalledWith({
      name: 'support',
      sources: [
        {id: 'kb-abc123', type: 'knowledge-base'},
        {id: 'proj-config.staging', type: 'dataset'},
      ],
    })
  })

  test('edits an endpoint addressed by its ID under its name', async () => {
    const {error} = await testCommand(UpdateMcpEndpointCommand, [
      'mcpabc123',
      '--organization',
      'org-abc123',
      '--title',
      'New',
    ])

    if (error) throw error
    expect(mockEdit).toHaveBeenCalledWith({name: 'support', title: 'New'})
  })

  test('keeps the settings when --dataset names the current dataset', async () => {
    const {error} = await testCommand(UpdateMcpEndpointCommand, [
      ...base,
      '--project',
      'proj1',
      '--dataset',
      'production',
      '--perspective',
      'raw',
    ])

    if (error) throw error
    expect(mockEdit).toHaveBeenCalledWith({
      name: 'support',
      sources: [
        {id: 'kb-abc123', type: 'knowledge-base'},
        {...mcpDoc.sources[1], perspective: 'raw'},
      ],
    })
  })

  test('stops serving the dataset with --no-dataset', async () => {
    const {error, stderr} = await testCommand(UpdateMcpEndpointCommand, [...base, '--no-dataset'])

    if (error) throw error
    expect(stderr).not.toContain('has no dataset')
    expect(mockEdit).toHaveBeenCalledWith({
      name: 'support',
      sources: [{id: 'kb-abc123', type: 'knowledge-base'}],
    })
  })

  test('changes only the passed settings of the current dataset, dropping unknown source fields', async () => {
    mockGet.mockResolvedValue({
      ...mcpDoc,
      sources: [{_key: 'k1', id: 'kb-abc123', type: 'knowledge-base'}, ...mcpDoc.sources.slice(1)],
    })

    const {error} = await testCommand(UpdateMcpEndpointCommand, [
      ...base,
      '--semantic-search',
      '--workspace',
      '',
    ])

    if (error) throw error
    expect(mockEdit).toHaveBeenCalledWith({
      name: 'support',
      sources: [
        {id: 'kb-abc123', type: 'knowledge-base'},
        {
          id: 'proj1.production',
          perspective: 'drafts',
          semanticSearch: true,
          type: 'dataset',
          workspace: null,
        },
      ],
    })
  })

  test('refuses dataset settings when the endpoint has no dataset source', async () => {
    mockGet.mockResolvedValue({...mcpDoc, sources: [{id: 'kb-abc123', type: 'knowledge-base'}]})

    const {error} = await testCommand(UpdateMcpEndpointCommand, [...base, '--perspective', 'raw'])

    expect(error?.message).toContain('MCP endpoint "support" has no dataset source')
    expect(error?.oclif?.exit).toBe(2)
    expect(mockEdit).not.toHaveBeenCalled()
  })

  test('refuses a GROQ filter when the endpoint has no dataset source', async () => {
    mockGet.mockResolvedValue({...mcpDoc, sources: [{id: 'kb-abc123', type: 'knowledge-base'}]})

    const {error} = await testCommand(UpdateMcpEndpointCommand, [
      ...base,
      '--groq-filter',
      '_type == "post"',
    ])

    expect(error?.message).toContain('MCP endpoint "support" has no dataset source')
    expect(error?.oclif?.exit).toBe(2)
    expect(mockEdit).not.toHaveBeenCalled()
  })

  test('sends a GROQ filter alone without touching the sources', async () => {
    const {error} = await testCommand(UpdateMcpEndpointCommand, [
      ...base,
      '--groq-filter',
      '_type == "post"',
    ])

    if (error) throw error
    expect(mockEdit).toHaveBeenCalledWith({groqFilter: '_type == "post"', name: 'support'})
  })

  test('clears the GROQ filter on an endpoint without a dataset', async () => {
    mockGet.mockResolvedValue({...mcpDoc, sources: [{id: 'kb-abc123', type: 'knowledge-base'}]})

    const {error} = await testCommand(UpdateMcpEndpointCommand, [...base, '--groq-filter', ''])

    if (error) throw error
    expect(mockEdit).toHaveBeenCalledWith({groqFilter: null, name: 'support'})
  })

  test('refuses to remove the last source', async () => {
    mockGet.mockResolvedValue({...mcpDoc, sources: [{id: 'kb-abc123', type: 'knowledge-base'}]})

    const {error} = await testCommand(UpdateMcpEndpointCommand, [
      ...base,
      '--remove-knowledge-base',
      'kb-abc123',
    ])

    expect(error?.message).toContain('An MCP endpoint needs at least one knowledge base or dataset')
    expect(error?.oclif?.exit).toBe(2)
    expect(mockEdit).not.toHaveBeenCalled()
  })

  test('errors when a source change targets an endpoint that does not exist', async () => {
    mockGet.mockResolvedValue(null)

    const {error} = await testCommand(UpdateMcpEndpointCommand, [...base, '--perspective', 'raw'])

    expect(error?.message).toContain('MCP endpoint "support" not found')
    expect(error?.oclif?.exit).toBe(1)
    expect(mockEdit).not.toHaveBeenCalled()
  })

  test('errors when reading the current sources fails', async () => {
    mockGet.mockRejectedValue(new Error('Store unavailable'))

    const {error} = await testCommand(UpdateMcpEndpointCommand, [...base, '--perspective', 'raw'])

    expect(error?.message).toContain('Failed to get MCP endpoint: Store unavailable')
    expect(error?.oclif?.exit).toBe(1)
    expect(mockEdit).not.toHaveBeenCalled()
  })

  test('rejects a knowledge base passed to both add and remove', async () => {
    const {error} = await testCommand(UpdateMcpEndpointCommand, [
      ...base,
      '--add-knowledge-base',
      'kb-def456',
      '--remove-knowledge-base',
      'kb-def456',
    ])

    expect(error?.message).toContain(
      '"kb-def456" is passed to both `--add-knowledge-base` and `--remove-knowledge-base`',
    )
    expect(error?.oclif?.exit).toBe(2)
    expect(mockGet).not.toHaveBeenCalled()
  })

  test('points --knowledge-base users to the add and remove flags', async () => {
    const {error} = await testCommand(UpdateMcpEndpointCommand, [
      ...base,
      '--knowledge-base',
      'kb-def456',
    ])

    expect(error?.message).toContain('Use `--add-knowledge-base` or `--remove-knowledge-base`')
    expect(error?.oclif?.exit).toBe(2)
    expect(mockEdit).not.toHaveBeenCalled()
  })

  test('rejects --no-dataset together with dataset settings', async () => {
    const {error} = await testCommand(UpdateMcpEndpointCommand, [
      ...base,
      '--no-dataset',
      '--perspective',
      'raw',
    ])

    expect(error?.message).toContain('`--no-dataset` cannot be combined with')
    expect(error?.oclif?.exit).toBe(2)
    expect(mockEdit).not.toHaveBeenCalled()
  })

  test('requires at least one change', async () => {
    const {error} = await testCommand(UpdateMcpEndpointCommand, base)

    expect(error?.message).toContain('--title')
    expect(mockEdit).not.toHaveBeenCalled()
  })

  test('rejects an empty --title', async () => {
    const {error} = await testCommand(UpdateMcpEndpointCommand, [...base, '--title', ' '])

    expect(error?.message).toContain('`--title` cannot be empty')
    expect(mockEdit).not.toHaveBeenCalled()
  })

  test('refuses an endpoint a blueprint manages, naming its stack', async () => {
    mockRequest
      .mockResolvedValueOnce([{stackId: 'ST-1'}])
      .mockResolvedValueOnce({name: 'production'})

    const {error} = await testCommand(UpdateMcpEndpointCommand, [...base, '--title', 'New'])

    expect(error?.message).toContain(
      'The blueprint stack "production" manages MCP endpoint "support"',
    )
    expect(error?.oclif?.exit).toBe(2)
    expect(mockEdit).not.toHaveBeenCalled()
    expect(mockRequest).toHaveBeenNthCalledWith(1, {
      headers: {'x-sanity-scope-id': 'org-abc123', 'x-sanity-scope-type': 'organization'},
      query: {id: 'mcpabc123', type: 'sanity.context.mcp'},
      url: '/blueprints/resources/search',
    })
  })

  test('refuses without a stack name when the caller cannot read Blueprints', async () => {
    mockRequest.mockRejectedValueOnce(httpError(403, 'Managed', {errorCode: 'RESOURCE_MANAGED'}))

    const {error} = await testCommand(UpdateMcpEndpointCommand, [...base, '--title', 'New'])

    expect(error?.message).toContain('A blueprint manages MCP endpoint "support"')
    expect(mockEdit).not.toHaveBeenCalled()
  })

  test('fails with not found before the blueprint lookup for an endpoint that does not exist', async () => {
    mockGet.mockResolvedValue(null)

    const {error} = await testCommand(UpdateMcpEndpointCommand, [...base, '--title', 'New'])

    expect(error?.message).toContain('MCP endpoint "support" not found')
    expect(error?.oclif?.exit).toBe(1)
    expect(mockRequest).not.toHaveBeenCalled()
    expect(mockEdit).not.toHaveBeenCalled()
  })

  test('errors when the endpoint disappears before the edit', async () => {
    mockEdit.mockRejectedValue(httpError(404))

    const {error} = await testCommand(UpdateMcpEndpointCommand, [...base, '--title', 'New'])

    expect(error?.message).toContain('MCP endpoint "support" not found')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('errors when the API call fails', async () => {
    mockEdit.mockRejectedValue(new Error('Invalid filter'))

    const {error} = await testCommand(UpdateMcpEndpointCommand, [...base, '--title', 'New'])

    expect(error?.message).toContain('Failed to update MCP endpoint: Invalid filter')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('redacts title, instructions and GROQ filter from command telemetry', () => {
    const result = parseArguments(
      [
        'node',
        'sanity',
        'context',
        'mcp',
        'update',
        'support',
        '--title=Internal',
        '--instructions=Secret plans',
        '--groq-filter=_type == "secret"',
        '--perspective=raw',
      ],
      UpdateMcpEndpointCommand,
    )

    expect(result.extraArguments).toEqual([
      '--title',
      '--instructions',
      '--groq-filter',
      '--perspective=raw',
    ])
  })
})
