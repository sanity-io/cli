import {ProjectRootNotFoundError} from '@sanity/cli-core'
import {runWithCliExecutionContext} from '@sanity/cli-core/executionContext'
import {exitCodes} from '@sanity/cli-core/ExitCodes'
import {testCommand} from '@sanity/cli-test'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {QueryDocumentCommand} from '../query.js'

const testProjectId = 'test-project'
const testDataset = 'production'

const defaultMocks = {
  cliConfig: {api: {dataset: testDataset, projectId: testProjectId}},
  projectRoot: {
    directory: '/test/path',
    path: '/test/path/sanity.config.ts',
    type: 'studio' as const,
  },
  token: 'test-token',
}

const mockGetCliToken = vi.hoisted(() => vi.fn())
const mockFetch = vi.hoisted(() => vi.fn())
const mockCheckout = vi.hoisted(() => vi.fn())
const hasBlueprintConfig = vi.hoisted(() => vi.fn())
const mockGetDeployedStack = vi.hoisted(() => vi.fn())
const mockGetProjectCliClient = vi.hoisted(() =>
  vi.fn().mockResolvedValue({
    fetch: mockFetch,
  }),
)

vi.mock('../../../util/checkoutBlueprint.js', () => ({
  getCheckoutBlueprint: mockCheckout,
  hasBlueprintConfig,
}))
vi.mock('../../../services/blueprints.js', () => ({getDeployedStack: mockGetDeployedStack}))

vi.mock('@sanity/cli-core', async () => {
  const actual = await vi.importActual('@sanity/cli-core')
  return {
    ...actual,
    getCliToken: mockGetCliToken,
    getProjectCliClient: mockGetProjectCliClient,
  }
})

describe('#documents:query', () => {
  afterEach(() => {
    mockCheckout.mockReset()
    mockGetDeployedStack.mockReset()
    vi.clearAllMocks()
    vi.unstubAllEnvs()
  })

  test.each([
    {dataset: 'deployed', flags: ['--blueprints'], hasConfig: true, projectId: 'blueprint-project'},
    {
      dataset: 'deployed',
      flags: ['--with-blueprints'],
      hasConfig: true,
      projectId: 'blueprint-project',
    },
    {dataset: testDataset, flags: [], hasConfig: true, projectId: testProjectId},
    {dataset: testDataset, flags: ['--no-blueprints'], hasConfig: true, projectId: testProjectId},
    {dataset: testDataset, flags: ['--blueprints'], hasConfig: false, projectId: testProjectId},
  ])(
    'uses project $projectId and dataset $dataset in a linked checkout with $flags',
    async ({dataset, flags, hasConfig, projectId}) => {
      hasBlueprintConfig.mockReturnValue(hasConfig)
      mockCheckout.mockReturnValue({
        scopeId: 'blueprint-project',
        scopeType: 'project',
        stackId: 'ST-checkout',
      })
      mockGetDeployedStack.mockResolvedValue({
        resources: [
          {
            externalId: 'blueprint-project:deployed',
            name: 'logical-name',
            type: 'sanity.project.dataset',
          },
        ],
      })
      mockFetch.mockResolvedValue([{_id: 'test-doc'}])

      const {stderr, stdout} = await testCommand(QueryDocumentCommand, ['*[0...1]', ...flags], {
        mocks: defaultMocks,
      })

      const usesDeprecatedFlag = flags.includes('--with-blueprints')
      const optedIn = flags.includes('--blueprints') || usesDeprecatedFlag
      const usesBlueprints = optedIn && hasConfig
      expect(hasBlueprintConfig).toHaveBeenCalledTimes(Number(optedIn))
      expect(mockCheckout).toHaveBeenCalledTimes(Number(usesBlueprints))
      expect(mockGetDeployedStack).toHaveBeenCalledTimes(Number(usesBlueprints))
      expect(
        /"--with-blueprints" flag has been deprecated\.[\s\S]*"--blueprints" instead\./.test(
          stderr,
        ),
      ).toBe(usesDeprecatedFlag)
      expect(mockGetProjectCliClient).toHaveBeenCalledWith(
        expect.objectContaining({dataset, projectId}),
      )
      expect(stdout).toContain('"_id": "test-doc"')
    },
  )

  test('executes query successfully with basic options', async () => {
    const mockResults = [
      {
        _id: 'movie1',
        _type: 'movie',
        title: 'The Matrix',
      },
      {
        _id: 'movie2',
        _type: 'movie',
        title: 'Inception',
      },
    ]

    mockFetch.mockResolvedValue(mockResults)

    const {stdout} = await testCommand(QueryDocumentCommand, ['*[_type == "movie"]'], {
      mocks: defaultMocks,
    })

    expect(stdout).toContain('"_id": "movie1"')
    expect(stdout).toContain('"title": "The Matrix"')
    expect(mockFetch).toHaveBeenCalledWith('*[_type == "movie"]')
  })

  test.each([
    {output: 'false', query: 'false', result: false},
    {output: '0', query: 'count([])', result: 0},
    {output: '""', query: '""', result: ''},
  ])('prints $output for query $query', async ({output, query, result}) => {
    mockFetch.mockResolvedValue(result)

    const {error, stdout} = await testCommand(QueryDocumentCommand, [query], {
      mocks: defaultMocks,
    })

    expect(error).toBeUndefined()
    expect(stdout).toBe(`${output}\n`)
  })

  test('executes query with pretty flag for colorized output', async () => {
    const mockResults = [{_id: 'test', title: 'Test Movie'}]

    mockFetch.mockResolvedValue(mockResults)

    // Set FORCE_COLOR to enable colorization
    vi.stubEnv('FORCE_COLOR', '1')

    const {stdout} = await testCommand(QueryDocumentCommand, ['*[_type == "movie"]', '--pretty'], {
      capture: {
        stripAnsi: false,
      },
      mocks: defaultMocks,
    })

    expect(mockFetch).toHaveBeenCalledWith('*[_type == "movie"]')
    expect(stdout).toContain('"_id"')
    expect(stdout).toContain('test')
    // eslint-disable-next-line no-control-regex
    expect(stdout).toMatch(/\u001B\[\d+m/)
  })

  test('uses dataset flag to override config', async () => {
    const mockResults = [{_id: 'test', title: 'Test'}]
    const overrideDataset = 'staging'

    mockFetch.mockResolvedValue(mockResults)

    const {stdout} = await testCommand(
      QueryDocumentCommand,
      ['*[_type == "movie"]', '--dataset', overrideDataset],
      {
        mocks: defaultMocks,
      },
    )

    expect(stdout).toContain('"_id": "test"')
    expect(mockFetch).toHaveBeenCalledWith('*[_type == "movie"]')
  })

  test('does not read the API version environment variable under an execution context', async () => {
    vi.stubEnv('SANITY_CLI_QUERY_API_VERSION', 'v2023-01-01')
    mockFetch.mockResolvedValue([{_id: 'test'}])

    await runWithCliExecutionContext({token: 'context-token'}, () =>
      testCommand(QueryDocumentCommand, ['*[_type == "movie"]'], {mocks: defaultMocks}),
    )

    expect(mockGetProjectCliClient).toHaveBeenCalledWith(
      expect.objectContaining({apiVersion: '2025-08-15'}),
    )
  })

  test('queries an explicit public dataset without a token or Stack access', async () => {
    hasBlueprintConfig.mockReturnValue(true)
    mockGetCliToken.mockResolvedValueOnce(undefined)
    mockFetch.mockResolvedValue([])

    const {error} = await testCommand(QueryDocumentCommand, [
      '*',
      '--anonymous',
      '--blueprints',
      '--project',
      'public-project',
      '--dataset',
      'preview',
    ])

    expect(error).toBeUndefined()
    expect(mockCheckout).not.toHaveBeenCalled()
    expect(mockGetDeployedStack).not.toHaveBeenCalled()
    expect(mockGetProjectCliClient).toHaveBeenCalledWith(
      expect.objectContaining({
        dataset: 'preview',
        projectId: 'public-project',
        requireUser: false,
      }),
    )
    expect(mockFetch).toHaveBeenCalledWith('*')
  })

  test('uses anonymous flag to skip authentication', async () => {
    const mockResults = [{_id: 'test', title: 'Test'}]

    mockFetch.mockResolvedValue(mockResults)

    const {stdout} = await testCommand(
      QueryDocumentCommand,
      ['*[_type == "movie"]', '--anonymous'],
      {
        mocks: defaultMocks,
      },
    )

    expect(stdout).toContain('"_id": "test"')
    expect(mockFetch).toHaveBeenCalledWith('*[_type == "movie"]')
  })

  test('uses custom API version', async () => {
    const mockResults = [{_id: 'test', title: 'Test'}]
    const customApiVersion = 'v2021-06-07'

    mockFetch.mockResolvedValue(mockResults)

    const {stdout} = await testCommand(
      QueryDocumentCommand,
      ['*[_type == "movie"]', '--api-version', customApiVersion],
      {
        mocks: defaultMocks,
      },
    )

    expect(stdout).toContain('"_id": "test"')
    expect(mockFetch).toHaveBeenCalledWith('*[_type == "movie"]')
  })

  test('shows warning and uses default API version when not specified', async () => {
    const mockResults = [{_id: 'test', title: 'Test'}]

    mockFetch.mockResolvedValue(mockResults)

    const {stderr, stdout} = await testCommand(QueryDocumentCommand, ['*[_type == "movie"]'], {
      mocks: defaultMocks,
    })

    expect(stderr).toContain('--api-version not specified, using `2025-08-15`')
    expect(stdout).toContain('"_id": "test"')
  })

  test('fails when no dataset is configured or provided', async () => {
    const {error} = await testCommand(QueryDocumentCommand, ['*[_type == "movie"]'], {
      mocks: {
        ...defaultMocks,
        cliConfig: {api: {projectId: testProjectId}},
      },
    })

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('Dataset is required')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
  })

  test.each([null, undefined])('fails when query returns %s', async (result) => {
    mockFetch.mockResolvedValue(result)

    const {error} = await testCommand(QueryDocumentCommand, ['*[_type == "nonexistent"]'], {
      mocks: defaultMocks,
    })

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('Query returned no results')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('handles query execution errors', async () => {
    const queryError = new Error('Invalid query syntax')

    mockFetch.mockRejectedValue(queryError)

    const {error} = await testCommand(QueryDocumentCommand, ['invalid query'], {
      mocks: defaultMocks,
    })

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('Invalid GROQ query syntax: Invalid query syntax')
    expect(error?.message).toContain('Query: invalid query')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('uses environment variable for API version when set', async () => {
    const mockResults = [{_id: 'test', title: 'Test'}]
    const envApiVersion = 'v2023-01-01'

    // Mock environment variable
    vi.stubEnv('SANITY_CLI_QUERY_API_VERSION', envApiVersion)

    mockFetch.mockResolvedValue(mockResults)

    const {stdout} = await testCommand(QueryDocumentCommand, ['*[_type == "movie"]'], {
      mocks: defaultMocks,
    })

    expect(stdout).toContain('"_id": "test"')
    expect(mockFetch).toHaveBeenCalledWith('*[_type == "movie"]')
    expect(mockGetProjectCliClient).toHaveBeenCalledWith(
      expect.objectContaining({apiVersion: envApiVersion}),
    )
  })

  describe('outside project context', () => {
    const noProjectRootMocks = {
      cliConfigError: new ProjectRootNotFoundError('No project root found'),
      token: 'test-token',
    }

    afterEach(() => {
      vi.clearAllMocks()
      vi.unstubAllEnvs()
    })

    test('works with --project and --dataset flags when no project root', async () => {
      const mockResults = [{_id: 'doc1', _type: 'post', title: 'Hello'}]

      mockFetch.mockResolvedValue(mockResults)

      const {error, stdout} = await testCommand(
        QueryDocumentCommand,
        ['*[_type == "post"]', '--project', 'flag-project', '--dataset', 'staging'],
        {
          mocks: noProjectRootMocks,
        },
      )

      if (error) throw error
      expect(stdout).toContain('"_id": "doc1"')
      expect(stdout).toContain('"title": "Hello"')
      expect(mockFetch).toHaveBeenCalledWith('*[_type == "post"]')
      expect(mockGetProjectCliClient).toHaveBeenCalledWith(
        expect.objectContaining({dataset: 'staging', projectId: 'flag-project'}),
      )
    })

    test('errors when no project root with --project but no --dataset', async () => {
      const {error} = await testCommand(
        QueryDocumentCommand,
        ['*[_type == "post"]', '--project', 'flag-project'],
        {
          mocks: noProjectRootMocks,
        },
      )

      expect(error).toBeInstanceOf(Error)
      expect(error?.message).toContain('Dataset is required')
      expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    })
  })
})
