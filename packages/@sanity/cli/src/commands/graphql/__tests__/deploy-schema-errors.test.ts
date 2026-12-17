import {exitCodes} from '@sanity/cli-core/ExitCodes'
import {testCommand} from '@sanity/cli-test'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {SchemaError} from '../../../actions/graphql/SchemaError.js'
import {type ExtractedGraphQLAPI} from '../../../actions/graphql/types.js'
import {
  deployGraphQLAPI,
  getClientUrl,
  getCurrentSchemaProps,
  validateGraphQLAPI,
} from '../../../services/graphql.js'
import {hasBlueprintConfig} from '../../../util/checkoutBlueprint.js'
import {GraphQLDeployCommand} from '../deploy.js'

const mockExtractGraphQLAPIs = vi.hoisted(() => vi.fn())
const mockConfirm = vi.hoisted(() => vi.fn())
const mockResolveCommandTarget = vi.hoisted(() => vi.fn())

vi.mock('../../../actions/graphql/extractGraphQLAPIs.js', () => ({
  extractGraphQLAPIs: mockExtractGraphQLAPIs,
}))
vi.mock('../../../actions/targets/resolveCommandTarget.js', () => ({
  resolveCommandTarget: mockResolveCommandTarget,
}))
vi.mock('../../../services/graphql.js', () => ({
  deployGraphQLAPI: vi.fn(),
  getClientUrl: vi.fn(),
  getCurrentSchemaProps: vi.fn(),
  validateGraphQLAPI: vi.fn(),
}))

vi.mock('../../../util/checkoutBlueprint.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../util/checkoutBlueprint.js')>()),
  hasBlueprintConfig: vi.fn(() => false),
}))

vi.mock('@sanity/cli-core/ux', async () => {
  const actual = await vi.importActual('@sanity/cli-core/ux')
  return {
    ...actual,
    confirm: mockConfirm,
  }
})

const defaultMocks = {
  cliConfig: {api: {dataset: 'production', projectId: 'test-project'}},
  projectRoot: {
    directory: '/test/path',
    path: '/test/path/sanity.config.ts',
    type: 'studio' as const,
  },
  token: 'test-token',
}

describe('#graphql:deploy schema errors', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  test('catches SchemaError from extractGraphQLAPIs and prints formatted errors', async () => {
    const problemGroups = [
      {
        path: [{kind: 'type' as const, name: 'post', type: 'document'}],
        problems: [{message: 'Unknown type: "nonExistent"', severity: 'error' as const}],
      },
      {
        path: [
          {kind: 'type' as const, name: 'author', type: 'document'},
          {kind: 'property' as const, name: 'bio'},
        ],
        problems: [{message: 'Invalid field definition', severity: 'error' as const}],
      },
    ]

    mockExtractGraphQLAPIs.mockRejectedValue(new SchemaError(problemGroups))

    const {error, stderr} = await testCommand(GraphQLDeployCommand, [], {mocks: defaultMocks})

    expect(error).toBeDefined()
    expect(error?.message).toContain('Fix the schema errors above and try again')
    expect(error?.oclif?.exit).toBe(1)
    expect(stderr).toContain('Found errors in schema:')
  })

  test('includes original error message when extractGraphQLAPIs fails with non-SchemaError', async () => {
    mockExtractGraphQLAPIs.mockRejectedValue(new Error('Vite failed to load config'))

    const {error} = await testCommand(GraphQLDeployCommand, [], {mocks: defaultMocks})

    expect(error).toBeDefined()
    expect(error?.message).toContain('Failed to resolve GraphQL APIs')
    expect(error?.message).toContain('Vite failed to load config')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('does not treat warning-only schema errors as SchemaError', async () => {
    // When the worker encounters a schema error with only warning-severity problems,
    // it re-throws the original error (not a SchemaError). This ensures warnings
    // don't silently swallow the error — the user sees the original error message
    // rather than the "Fix the schema errors above" message meant for actual errors.
    const warningError = new Error('Schema validation produced warnings')
    mockExtractGraphQLAPIs.mockRejectedValue(warningError)

    const {error, stderr} = await testCommand(GraphQLDeployCommand, [], {mocks: defaultMocks})

    expect(error).toBeDefined()
    expect(error?.message).toContain('Failed to resolve GraphQL APIs')
    expect(error?.message).toContain('Schema validation produced warnings')
    // Should NOT show the SchemaError-specific message
    expect(stderr).not.toContain('Found errors in schema:')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('includes original message for multi-workspace config errors', async () => {
    mockExtractGraphQLAPIs.mockRejectedValue(
      new Error(
        'Multiple workspaces/sources configured. You must define an array of GraphQL APIs in `sanity.cli.ts`',
      ),
    )

    const {error} = await testCommand(GraphQLDeployCommand, [], {mocks: defaultMocks})

    expect(error).toBeDefined()
    expect(error?.message).toContain('Failed to resolve GraphQL APIs')
    expect(error?.message).toContain('Multiple workspaces/sources configured')
    expect(error?.oclif?.exit).toBe(1)
  })

  describe('deprecated `source` option', () => {
    test('warns before resolving GraphQL APIs configured with `source`', async () => {
      mockExtractGraphQLAPIs.mockRejectedValue(
        new Error('Source "archive" not found in workspace "default"'),
      )

      const {error, stderr} = await testCommand(GraphQLDeployCommand, [], {
        mocks: {
          ...defaultMocks,
          cliConfig: {
            ...defaultMocks.cliConfig,
            graphql: [
              {id: 'production', workspace: 'default'},
              {source: 'archive', workspace: 'default'},
            ],
          },
        },
      })

      expect(stderr).toContain('The `source` option for GraphQL APIs is deprecated')
      expect(stderr).toContain('used by GraphQL API at index 1')
      expect(error?.message).toContain('Source "archive" not found in workspace "default"')
    })

    test('does not warn when no GraphQL API uses `source`', async () => {
      mockExtractGraphQLAPIs.mockResolvedValue([])

      const {stderr} = await testCommand(GraphQLDeployCommand, [], {
        mocks: {
          ...defaultMocks,
          cliConfig: {
            ...defaultMocks.cliConfig,
            graphql: [{id: 'production', workspace: 'default'}],
          },
        },
      })

      expect(stderr).not.toContain('`source`')
    })
  })

  describe('per-API extraction errors', () => {
    test('reports per-API schema errors and exits with code 1', async () => {
      const apis: ExtractedGraphQLAPI[] = [
        {
          dataset: 'production',
          projectId: 'test-project',
          schemaErrors: [
            {
              path: [{kind: 'type' as const, name: 'post', type: 'document'}],
              problems: [{message: 'Unknown type: "badRef"', severity: 'error' as const}],
            },
          ],
        },
      ]
      mockExtractGraphQLAPIs.mockResolvedValue(apis)

      const {error, stderr} = await testCommand(GraphQLDeployCommand, [], {mocks: defaultMocks})

      expect(error).toBeDefined()
      expect(error?.oclif?.exit).toBe(1)
      expect(stderr).toContain('Schema errors in production/default:')
    })

    test('reports per-API extraction errors and exits with code 1', async () => {
      const apis: ExtractedGraphQLAPI[] = [
        {
          dataset: 'production',
          extractionError: 'Cannot read properties of undefined',
          projectId: 'test-project',
        },
      ]
      mockExtractGraphQLAPIs.mockResolvedValue(apis)

      const {error, stdout} = await testCommand(GraphQLDeployCommand, [], {mocks: defaultMocks})

      expect(error).toBeDefined()
      expect(error?.oclif?.exit).toBe(1)
      expect(stdout).toContain('Cannot read properties of undefined')
    })

    test('reports all per-API errors instead of stopping at first', async () => {
      const apis: ExtractedGraphQLAPI[] = [
        {
          dataset: 'production',
          id: 'api-one',
          projectId: 'test-project',
          schemaErrors: [
            {
              path: [{kind: 'type' as const, name: 'post', type: 'document'}],
              problems: [{message: 'Error in api-one', severity: 'error' as const}],
            },
          ],
        },
        {
          dataset: 'staging',
          extractionError: 'Error in api-two',
          id: 'api-two',
          projectId: 'test-project',
        },
      ]
      mockExtractGraphQLAPIs.mockResolvedValue(apis)

      const {error, stderr, stdout} = await testCommand(GraphQLDeployCommand, [], {
        mocks: defaultMocks,
      })

      expect(error).toBeDefined()
      expect(error?.oclif?.exit).toBe(1)
      // Both errors should be reported, not just the first
      expect(stderr).toContain('Schema errors in production/default:')
      expect(stdout).toContain('Error in api-two')
    })

    test('handles missing extraction result', async () => {
      const apis: ExtractedGraphQLAPI[] = [
        {
          dataset: 'production',
          projectId: 'test-project',
          // No extracted, no schemaErrors, no extractionError
        },
      ]
      mockExtractGraphQLAPIs.mockResolvedValue(apis)

      const {error, stdout} = await testCommand(GraphQLDeployCommand, [], {mocks: defaultMocks})

      expect(error).toBeDefined()
      expect(error?.oclif?.exit).toBe(1)
      expect(stdout).toContain('No extraction result')
    })
  })

  test.each([
    {
      args: ['--blueprints'],
      mode: 'linked Blueprint',
      targetDataset: 'stack-preview',
    },
    {
      args: ['--blueprints', '--project', 'target-project', '--dataset', 'explicit-preview'],
      datasetFlag: 'explicit-preview',
      mode: 'explicit Blueprint',
      projectFlag: 'target-project',
      targetDataset: 'explicit-preview',
    },
    {
      args: ['--no-blueprints', '--project', 'target-project'],
      mode: 'Classic',
      targetDataset: 'production',
    },
  ])(
    'validates and deploys to the $mode target',
    async ({args, datasetFlag, projectFlag, targetDataset}) => {
      const targetProject = 'target-project'
      const blueprints = args.includes('--blueprints')
      if (blueprints) {
        vi.mocked(hasBlueprintConfig).mockReturnValueOnce(true)
        mockResolveCommandTarget.mockResolvedValueOnce({
          dataset: targetDataset,
          projectId: targetProject,
        })
      }
      mockExtractGraphQLAPIs.mockResolvedValueOnce([
        {
          dataset: 'production',
          extracted: {interfaces: [{fields: [], kind: 'Interface', name: 'Document'}], types: []},
          projectId: 'configured-project',
        },
      ] satisfies ExtractedGraphQLAPI[])
      vi.mocked(getCurrentSchemaProps).mockResolvedValueOnce({
        currentGeneration: 'gen3',
        playgroundEnabled: false,
      })
      vi.mocked(validateGraphQLAPI).mockResolvedValueOnce({
        breakingChanges: [],
        dangerousChanges: [],
        validationError: '',
      })
      vi.mocked(deployGraphQLAPI).mockResolvedValueOnce({
        location: `/v1/graphql/${targetDataset}/default`,
      })
      vi.mocked(getClientUrl).mockResolvedValueOnce(
        `https://${targetProject}.api.sanity.io/v1/graphql/${targetDataset}/default`,
      )

      const {error, stdout} = await testCommand(GraphQLDeployCommand, args, {
        mocks: {...defaultMocks, isInteractive: false},
      })

      if (error) throw error
      const target = {dataset: targetDataset, projectId: targetProject, tag: 'default'}
      expect(getCurrentSchemaProps).toHaveBeenCalledExactlyOnceWith(
        targetProject,
        targetDataset,
        'default',
      )
      expect(validateGraphQLAPI).toHaveBeenCalledExactlyOnceWith(expect.objectContaining(target))
      expect(deployGraphQLAPI).toHaveBeenCalledExactlyOnceWith(expect.objectContaining(target))
      if (blueprints) {
        expect(stdout).toContain(`Using Blueprint target ${targetProject}.${targetDataset}`)
        expect(mockResolveCommandTarget).toHaveBeenCalledExactlyOnceWith({
          dataset: datasetFlag,
          mode: 'blueprints',
          needsDataset: true,
          project: projectFlag,
          requiredProjectPermissions: [{grant: 'manage', permission: 'sanity.project.graphql'}],
          unattended: true,
        })
      } else {
        expect(mockResolveCommandTarget).not.toHaveBeenCalled()
      }
    },
  )

  describe('multi-API flag override', () => {
    const multiApiMocks = {
      ...defaultMocks,
      cliConfig: {
        api: {dataset: 'production', projectId: 'test-project'},
        graphql: [
          {id: 'api-1', tag: 'default'},
          {id: 'api-2', tag: 'staging'},
        ],
      },
    }

    test('warns and prompts when flags override multiple APIs', async () => {
      const apis: ExtractedGraphQLAPI[] = [
        {dataset: 'production', extracted: {interfaces: [], types: []}, projectId: 'test-project'},
        {dataset: 'staging', extracted: {interfaces: [], types: []}, projectId: 'test-project'},
      ]
      mockExtractGraphQLAPIs.mockResolvedValue(apis)
      mockConfirm.mockResolvedValue(false)

      const {error, stderr, stdout} = await testCommand(GraphQLDeployCommand, ['--tag', 'custom'], {
        mocks: {...multiApiMocks, isInteractive: true},
      })

      expect(error).toBeDefined()
      expect(error?.oclif?.exit).toBe(exitCodes.USER_ABORT)
      expect(stderr).toContain('--tag')
      expect(stderr).toContain('for ALL APIs')
      expect(stdout).toContain('GraphQL deployment cancelled')
    })

    test('asks unattended Classic users to confirm a project override with --yes', async () => {
      mockExtractGraphQLAPIs.mockResolvedValue([
        {dataset: 'production', projectId: 'test-project', tag: 'default'},
        {dataset: 'staging', projectId: 'test-project', tag: 'staging'},
      ] satisfies ExtractedGraphQLAPI[])

      const {error, stderr} = await testCommand(
        GraphQLDeployCommand,
        ['--no-blueprints', '--project', 'override-project'],
        {mocks: {...multiApiMocks, isInteractive: false}},
      )

      expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
      expect(error?.message).toContain('Pass `--yes` to continue')
      expect(stderr).toContain('--project')
      expect(getCurrentSchemaProps).not.toHaveBeenCalled()
    })

    test('requires --yes for unattended Blueprint target overrides even with --force', async () => {
      vi.mocked(hasBlueprintConfig).mockReturnValueOnce(true)
      mockResolveCommandTarget.mockResolvedValueOnce({
        dataset: 'stack-preview',
        projectId: 'stack-project',
      })
      mockExtractGraphQLAPIs.mockResolvedValue([
        {dataset: 'production', id: 'api-1', projectId: 'test-project', tag: 'default'},
        {dataset: 'staging', id: 'api-2', projectId: 'test-project', tag: 'staging'},
      ] satisfies ExtractedGraphQLAPI[])

      const {error, stderr} = await testCommand(GraphQLDeployCommand, ['--blueprints', '--force'], {
        mocks: {...multiApiMocks, isInteractive: false},
      })

      expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
      expect(error?.message).toContain('Pass `--yes` to continue')
      const warning = stderr.replaceAll(/[›\s]+/g, ' ')
      expect(warning).toContain('project "stack-project" and dataset "stack-preview"')
      expect(warning).toContain('rerun with `--no-blueprints`')
      expect(warning).toContain('leave out `--project` and `--dataset`')
      expect(getCurrentSchemaProps).not.toHaveBeenCalled()
    })

    test.each([
      {
        args: ['--blueprints'],
        configuredDataset: 'stack-preview',
        configuredProject: 'stack-project',
      },
      {
        args: ['--blueprints', '--yes'],
        configuredDataset: 'production',
        configuredProject: 'test-project',
      },
      {
        args: ['--blueprints', '-y'],
        configuredDataset: 'production',
        configuredProject: 'test-project',
      },
      {
        args: ['--no-blueprints', '--project', 'stack-project', '--yes'],
        configuredDataset: 'stack-preview',
        configuredProject: 'test-project',
      },
    ])(
      'reports breaking changes after selecting a target with $args',
      async ({args, configuredDataset, configuredProject}) => {
        if (args.includes('--blueprints')) {
          vi.mocked(hasBlueprintConfig).mockReturnValueOnce(true)
          mockResolveCommandTarget.mockResolvedValueOnce({
            dataset: 'stack-preview',
            projectId: 'stack-project',
          })
        }
        mockExtractGraphQLAPIs.mockResolvedValue(
          ['default', 'staging'].map((tag): ExtractedGraphQLAPI => ({
            dataset: configuredDataset,
            extracted: {interfaces: [{fields: [], kind: 'Interface', name: 'Document'}], types: []},
            projectId: configuredProject,
            tag,
          })),
        )
        vi.mocked(getCurrentSchemaProps).mockResolvedValue({
          currentGeneration: 'gen3',
          playgroundEnabled: false,
        })
        vi.mocked(validateGraphQLAPI).mockResolvedValue({
          breakingChanges: [{description: 'A field was removed', type: 'FIELD_REMOVED'}],
          dangerousChanges: [],
          validationError: '',
        })

        const {error, stdout} = await testCommand(GraphQLDeployCommand, ['--dry-run', ...args], {
          mocks: {...multiApiMocks, isInteractive: false},
        })

        expect(error?.oclif?.exit).toBe(exitCodes.RUNTIME_ERROR)
        expect(stdout).toContain('A field was removed')
        expect(mockConfirm).not.toHaveBeenCalled()
        expect(validateGraphQLAPI).toHaveBeenCalledTimes(2)
        expect(validateGraphQLAPI).toHaveBeenLastCalledWith(
          expect.objectContaining({
            dataset: 'stack-preview',
            projectId: 'stack-project',
            tag: 'staging',
          }),
        )
      },
    )

    test.each([
      {args: [], exit: exitCodes.USER_ABORT, isInteractive: true},
      {args: ['--force'], exit: exitCodes.USAGE_ERROR, isInteractive: false},
    ])('confirms Blueprint flag overrides with $args', async ({args, exit, isInteractive}) => {
      vi.mocked(hasBlueprintConfig).mockReturnValueOnce(true)
      mockResolveCommandTarget.mockResolvedValueOnce({
        dataset: 'stack-preview',
        projectId: 'stack-project',
      })
      mockExtractGraphQLAPIs.mockResolvedValue([
        {dataset: 'stack-preview', projectId: 'stack-project', tag: 'default'},
        {dataset: 'stack-preview', projectId: 'stack-project', tag: 'staging'},
      ] satisfies ExtractedGraphQLAPI[])
      mockConfirm.mockResolvedValue(false)

      const {error} = await testCommand(
        GraphQLDeployCommand,
        ['--blueprints', '--playground', ...args],
        {mocks: {...multiApiMocks, isInteractive}},
      )

      expect(error?.oclif?.exit).toBe(exit)
      if (isInteractive) {
        expect(mockConfirm).toHaveBeenCalledWith(
          expect.objectContaining({message: 'Continue with flag overrides for all APIs?'}),
        )
      } else {
        expect(error?.message).toContain('Pass `--yes` to continue')
        expect(mockConfirm).not.toHaveBeenCalled()
      }
      expect(getCurrentSchemaProps).not.toHaveBeenCalled()
    })

    test('checks for duplicate tags in the resolved Blueprint dataset', async () => {
      vi.mocked(hasBlueprintConfig).mockReturnValueOnce(true)
      mockResolveCommandTarget.mockResolvedValueOnce({
        dataset: 'stack-preview',
        projectId: 'stack-project',
      })
      mockExtractGraphQLAPIs.mockResolvedValue([
        {dataset: 'production', id: 'api-1', projectId: 'test-project'},
        {dataset: 'staging', id: 'api-2', projectId: 'test-project'},
      ] satisfies ExtractedGraphQLAPI[])

      const {error} = await testCommand(GraphQLDeployCommand, ['--blueprints'], {
        mocks: {...multiApiMocks, isInteractive: true},
      })

      expect(error?.message).toBe(
        'Multiple GraphQL APIs with the same dataset and tag found (stack-preview/default)',
      )
      expect(mockConfirm).not.toHaveBeenCalled()
    })

    test('reports the Blueprint target before confirming multiple API deployments', async () => {
      vi.mocked(hasBlueprintConfig).mockReturnValueOnce(true)
      mockResolveCommandTarget.mockResolvedValueOnce({
        dataset: 'stack-preview',
        projectId: 'stack-project',
      })
      mockExtractGraphQLAPIs.mockResolvedValue([
        {dataset: 'production', id: 'api-1', projectId: 'test-project'},
        {dataset: 'staging', id: 'api-2', projectId: 'test-project', tag: 'staging'},
      ] satisfies ExtractedGraphQLAPI[])
      mockConfirm.mockResolvedValueOnce(false)

      const {error, stdout} = await testCommand(GraphQLDeployCommand, ['--blueprints'], {
        mocks: {...multiApiMocks, isInteractive: true},
      })

      expect(error?.oclif?.exit).toBe(exitCodes.USER_ABORT)
      expect(stdout).toContain('Using Blueprint target stack-project.stack-preview')
      expect(mockConfirm).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Use one target project and dataset for all selected APIs?',
        }),
      )
    })

    test('skips confirmation with --force when flags override multiple APIs', async () => {
      const apis: ExtractedGraphQLAPI[] = [
        {dataset: 'production', extracted: {interfaces: [], types: []}, projectId: 'test-project'},
        {dataset: 'staging', extracted: {interfaces: [], types: []}, projectId: 'test-project'},
      ]
      mockExtractGraphQLAPIs.mockResolvedValue(apis)

      const {stderr} = await testCommand(
        GraphQLDeployCommand,
        ['--tag', 'custom', '--force', '--dry-run'],
        {mocks: multiApiMocks},
      )

      expect(stderr).toContain('--force specified, continuing')
      // Should not prompt
      expect(mockConfirm).not.toHaveBeenCalled()
    })
  })
})
