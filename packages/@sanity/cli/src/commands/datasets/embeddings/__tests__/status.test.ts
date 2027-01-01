import {exitCodes} from '@sanity/cli-core/ExitCodes'
import {select} from '@sanity/cli-core/ux'
import {testCommand} from '@sanity/cli-test'
import {cleanAll, pendingMocks} from 'nock'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {getDeployedStack} from '../../../../services/blueprints.js'
import {getCheckoutBlueprint, hasBlueprintConfig} from '../../../../util/checkoutBlueprint.js'
import {DatasetEmbeddingsStatusCommand} from '../status.js'

const mockListDatasets = vi.hoisted(() => vi.fn())
const mockGetEmbeddingsSettings = vi.hoisted(() => vi.fn())
const mockGetProjectCliClient = vi.hoisted(() =>
  vi.fn().mockResolvedValue({
    datasets: {getEmbeddingsSettings: mockGetEmbeddingsSettings, list: mockListDatasets},
  }),
)

vi.mock('../../../../services/blueprints.js', () => ({getDeployedStack: vi.fn()}))
vi.mock('../../../../util/checkoutBlueprint.js', () => ({
  getCheckoutBlueprint: vi.fn(),
  hasBlueprintConfig: vi.fn(),
}))

vi.mock('@sanity/cli-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sanity/cli-core')>()
  return {
    ...actual,
    getProjectCliClient: mockGetProjectCliClient,
  }
})

vi.mock('@sanity/cli-core/ux', async () => {
  const actual = await vi.importActual<typeof import('@sanity/cli-core/ux')>('@sanity/cli-core/ux')
  return {
    ...actual,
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

const mockSelect = vi.mocked(select)

function linkDatasets(datasets: string[]) {
  const scopeId = 'stack-project'
  const stackId = 'ST-checkout'
  vi.mocked(hasBlueprintConfig).mockReturnValue(true)
  vi.mocked(getCheckoutBlueprint).mockReturnValue({
    directory: '/blueprint',
    scopeId,
    scopeType: 'project',
    stackId,
  })
  vi.mocked(getDeployedStack).mockResolvedValue({
    id: stackId,
    name: 'Test Stack',
    resources: datasets.map((name) => ({
      externalId: `${scopeId}:${name}`,
      id: `resource-${name}`,
      name,
      type: 'sanity.project.dataset',
    })),
    scopeId,
    scopeType: 'project',
  })
}

describe('#dataset:embeddings:status', () => {
  afterEach(() => {
    const pending = pendingMocks()
    cleanAll()
    vi.clearAllMocks()
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    expect(pending, 'pending mocks').toEqual([])
  })

  test.each([
    {
      dataset: 'preview',
      flags: ['--blueprints', 'preview'],
      projectId: 'stack-project',
      readsStack: true,
    },
    {
      dataset: 'explicit',
      flags: ['explicit', '--blueprints', '--project', 'explicit-project'],
      projectId: 'explicit-project',
      readsStack: true,
    },
    {
      dataset: 'classic',
      flags: ['classic', '--no-blueprints'],
      projectId: testProjectId,
      readsStack: false,
    },
  ])(
    'checks embeddings in $projectId/$dataset with $flags',
    async ({dataset, flags, projectId, readsStack}) => {
      vi.stubEnv('SANITY_CLI_BLUEPRINTS_ENABLED', 'true')
      linkDatasets(['preview'])
      mockListDatasets.mockResolvedValue([{name: dataset}])
      mockGetEmbeddingsSettings.mockResolvedValue({enabled: false, status: 'inactive'})

      const {error, stdout} = await testCommand(DatasetEmbeddingsStatusCommand, flags, {
        mocks: {...defaultMocks, isInteractive: false},
      })

      expect(error).toBeUndefined()
      expect(stdout).toContain(`Dataset:    ${dataset}`)
      expect(mockGetProjectCliClient).toHaveBeenCalledWith(expect.objectContaining({projectId}))
      expect(mockGetEmbeddingsSettings).toHaveBeenCalledWith(dataset)
      expect(getDeployedStack).toHaveBeenCalledTimes(Number(readsStack))
    },
  )

  test('asks CI for the dataset argument when the Stack has multiple datasets', async () => {
    linkDatasets(['preview', 'production'])

    const {error} = await testCommand(DatasetEmbeddingsStatusCommand, ['--blueprints'], {
      mocks: {...defaultMocks, isInteractive: false},
    })

    expect(error?.message).toContain('Multiple deployed datasets match the linked Stack')
    expect(error?.message).toContain('Try again with `<dataset>`')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    expect(mockGetProjectCliClient).not.toHaveBeenCalled()
  })

  test('should display all fields for enabled dataset with projection', async () => {
    mockListDatasets.mockResolvedValue([{name: 'production'}])
    mockGetEmbeddingsSettings.mockResolvedValue({
      enabled: true,
      projection: '{ title, body }',
      status: 'ready',
    })

    const {stdout} = await testCommand(DatasetEmbeddingsStatusCommand, ['production'], {
      mocks: defaultMocks,
    })

    expect(mockGetEmbeddingsSettings).toHaveBeenCalledWith('production')
    expect(stdout).toContain('Dataset:    production')
    expect(stdout).toContain('Embeddings: enabled')
    expect(stdout).toContain('Projection: { title, body }')
    expect(stdout).toContain('Status:     ready')
  })

  test('should show disabled status and omit projection when unset', async () => {
    mockListDatasets.mockResolvedValue([{name: 'staging'}])
    mockGetEmbeddingsSettings.mockResolvedValue({
      enabled: false,
      status: 'inactive',
    })

    const {stdout} = await testCommand(DatasetEmbeddingsStatusCommand, ['staging'], {
      mocks: defaultMocks,
    })

    expect(stdout).toContain('Embeddings: disabled')
    expect(stdout).toContain('Status:     inactive')
    expect(stdout).not.toContain('Projection:')
  })

  test('should prompt for dataset when none specified', async () => {
    mockListDatasets.mockResolvedValue([{name: 'production'}, {name: 'staging'}])
    mockGetEmbeddingsSettings.mockResolvedValue({
      enabled: true,
      status: 'ready',
    })
    mockSelect.mockResolvedValue('staging')

    const {stdout} = await testCommand(DatasetEmbeddingsStatusCommand, [], {mocks: defaultMocks})

    expect(mockSelect).toHaveBeenCalled()
    expect(stdout).toContain('Dataset:    staging')
  })

  test('should require a dataset without prompting in unattended mode', async () => {
    const {error} = await testCommand(DatasetEmbeddingsStatusCommand, [], {
      mocks: {...defaultMocks, isInteractive: false},
    })

    expect(error?.message).toBe('Dataset name is required. Pass it as the `<dataset>` argument.')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    expect(mockListDatasets).not.toHaveBeenCalled()
    expect(mockSelect).not.toHaveBeenCalled()
  })

  test('should surface API errors from settings call', async () => {
    mockListDatasets.mockResolvedValue([{name: 'production'}])
    mockGetEmbeddingsSettings.mockRejectedValue(new Error('Not found'))

    const {error} = await testCommand(DatasetEmbeddingsStatusCommand, ['production'], {
      mocks: defaultMocks,
    })

    expect(error?.message).toContain('Failed to get embeddings settings: Not found')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('should error when specified dataset does not exist', async () => {
    mockListDatasets.mockResolvedValue([{name: 'production'}, {name: 'staging'}])

    const {error} = await testCommand(DatasetEmbeddingsStatusCommand, ['nonexistent'], {
      mocks: defaultMocks,
    })

    expect(error?.message).toContain("Dataset 'nonexistent' not found")
    expect(error?.oclif?.exit).toBe(1)
  })
})
