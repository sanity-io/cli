import {exitCodes} from '@sanity/cli-core/ExitCodes'
import {select} from '@sanity/cli-core/ux'
import {mockApi, testCommand} from '@sanity/cli-test'
import {cleanAll, pendingMocks} from 'nock'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {BACKUP_API_VERSION} from '../../../actions/backup/constants.js'
import {DisableBackupCommand} from '../disable.js'

const {getCheckoutBlueprint, getDeployedStack, hasBlueprintConfig} = vi.hoisted(() => ({
  getCheckoutBlueprint: vi.fn(),
  getDeployedStack: vi.fn(),
  hasBlueprintConfig: vi.fn(),
}))
vi.mock('../../../util/checkoutBlueprint.js', () => ({getCheckoutBlueprint, hasBlueprintConfig}))
vi.mock('../../../services/blueprints.js', () => ({getDeployedStack}))
vi.mock('../../../services/projects.js', () => ({projectExists: async () => true}))

const mockListDatasets = vi.hoisted(() => vi.fn())

vi.mock('@sanity/cli-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sanity/cli-core')>()
  return {
    ...actual,
    getProjectCliClient: vi.fn().mockResolvedValue({
      datasets: {
        list: mockListDatasets,
      } as never,
    }),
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

describe('#backup:disable', () => {
  afterEach(() => {
    const pending = pendingMocks()
    cleanAll()
    vi.clearAllMocks()
    expect(pending, 'pending mocks').toEqual([])
  })

  test('should disable backup for specified dataset', async () => {
    mockListDatasets.mockResolvedValue([{name: 'production'}])

    mockApi({
      apiVersion: BACKUP_API_VERSION,
      method: 'put',
      uri: `/projects/${testProjectId}/datasets/production/settings/backups`,
    }).reply(200, {enabled: false})

    const {stdout} = await testCommand(DisableBackupCommand, ['production'], {
      mocks: defaultMocks,
    })

    expect(stdout).toContain('Disabled daily backups for dataset production')
  })

  test('disables backups for the linked Stack dataset in Blueprints mode', async () => {
    hasBlueprintConfig.mockReturnValueOnce(true)
    getCheckoutBlueprint.mockReturnValueOnce({
      directory: '/test/path',
      scopeId: 'linked-project',
      scopeType: 'project',
      stackId: 'ST-checkout',
    })
    getDeployedStack.mockResolvedValueOnce({
      resources: [{externalId: 'linked-project:deployed', type: 'sanity.project.dataset'}],
    })
    mockListDatasets.mockResolvedValue([{name: 'production'}, {name: 'deployed'}])
    mockApi({
      apiVersion: BACKUP_API_VERSION,
      method: 'put',
      uri: '/projects/linked-project/datasets/deployed/settings/backups',
    }).reply(200, {enabled: false})

    const {error, stdout} = await testCommand(DisableBackupCommand, ['--blueprints', 'deployed'], {
      mocks: {...defaultMocks, isInteractive: false},
    })

    expect(error).toBeUndefined()
    expect(stdout).toContain('Disabled daily backups for dataset deployed')
  })

  test('can retry with the project flag and dataset argument when no Stack is linked', async () => {
    hasBlueprintConfig.mockReturnValueOnce(true)
    getCheckoutBlueprint.mockReturnValueOnce(undefined)
    const mocks = {...defaultMocks, isInteractive: false}

    const {error} = await testCommand(DisableBackupCommand, ['--blueprints'], {mocks})

    expect(error?.message).toContain('Try again with `--project <project-id> <dataset>`.')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)

    mockListDatasets.mockResolvedValue([{name: 'production'}])
    mockApi({
      apiVersion: BACKUP_API_VERSION,
      method: 'put',
      uri: '/projects/explicit-project/datasets/production/settings/backups',
    }).reply(200, {enabled: false})

    hasBlueprintConfig.mockReturnValueOnce(true)
    const retry = await testCommand(
      DisableBackupCommand,
      ['--blueprints', '--project', 'explicit-project', 'production'],
      {mocks},
    )

    expect(retry.error).toBeUndefined()
    expect(retry.stdout).toContain('Disabled daily backups for dataset production')
    expect(getCheckoutBlueprint).toHaveBeenCalledTimes(2)
  })

  test.each([
    {datasets: [], reason: 'No deployed dataset found in the linked Stack for this project.'},
    {
      datasets: ['production', 'staging'],
      reason: 'Multiple deployed datasets match the linked Stack.',
    },
  ])('suggests the dataset argument when $reason', async ({datasets, reason}) => {
    hasBlueprintConfig.mockReturnValueOnce(true)
    getCheckoutBlueprint.mockReturnValueOnce({
      directory: '/test/path',
      scopeId: 'linked-project',
      scopeType: 'project',
      stackId: 'ST-checkout',
    })
    getDeployedStack.mockResolvedValueOnce({
      resources: datasets.map((dataset) => ({
        externalId: `linked-project:${dataset}`,
        type: 'sanity.project.dataset',
      })),
    })

    const {error} = await testCommand(
      DisableBackupCommand,
      ['--blueprints', '--project', 'linked-project'],
      {
        mocks: {...defaultMocks, isInteractive: false},
      },
    )

    expect(error?.message).toBe(`${reason} Try again with \`<dataset>\`.`)
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
  })

  test('should prompt for dataset when none specified', async () => {
    mockListDatasets.mockResolvedValue([{name: 'production'}, {name: 'staging'}])

    mockApi({
      apiVersion: BACKUP_API_VERSION,
      method: 'put',
      uri: `/projects/${testProjectId}/datasets/production/settings/backups`,
    }).reply(200, {enabled: false})

    mockSelect.mockResolvedValue('production')

    const {stdout} = await testCommand(DisableBackupCommand, [], {
      mocks: defaultMocks,
    })

    expect(stdout).toContain('Disabled daily backups for dataset production')
    expect(mockSelect).toHaveBeenCalledWith({
      choices: [
        {name: 'production', value: 'production'},
        {name: 'staging', value: 'staging'},
      ],
      message: 'Select the dataset name:',
    })
  })

  test('should require a dataset in unattended mode', async () => {
    mockListDatasets.mockResolvedValue([{name: 'production'}])

    const {error} = await testCommand(DisableBackupCommand, [], {
      mocks: {...defaultMocks, isInteractive: false},
    })

    expect(error?.message).toBe(
      'Dataset is required in unattended mode. Pass it as the `<dataset>` argument.',
    )
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    expect(mockSelect).not.toHaveBeenCalled()
  })

  test('should fail when no project ID is available', async () => {
    const {error} = await testCommand(DisableBackupCommand, ['production'], {
      mocks: {
        ...defaultMocks,
        cliConfig: {api: undefined},
      },
    })

    expect(error?.message).toContain('Unable to determine project ID')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('should handle API errors gracefully', async () => {
    mockListDatasets.mockResolvedValue([{name: 'production'}])

    mockApi({
      apiVersion: BACKUP_API_VERSION,
      method: 'put',
      uri: `/projects/${testProjectId}/datasets/production/settings/backups`,
    }).reply(500, 'API request failed')

    const {error} = await testCommand(DisableBackupCommand, ['production'], {
      mocks: defaultMocks,
    })

    expect(error?.message).toContain('Disabling dataset backup failed:')
    expect(error?.message).toContain('API request failed')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('should fail when no datasets are available', async () => {
    mockListDatasets.mockResolvedValue([])

    const {error} = await testCommand(DisableBackupCommand, [], {
      mocks: defaultMocks,
    })

    expect(error?.message).toContain('No datasets found in this project')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('should handle dataset list fetch errors', async () => {
    mockListDatasets.mockRejectedValue(new Error('Failed to fetch datasets'))

    const {error} = await testCommand(DisableBackupCommand, [], {
      mocks: defaultMocks,
    })

    expect(error?.message).toContain('Failed to list datasets: Failed to fetch datasets')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('should fail when specified dataset does not exist', async () => {
    mockListDatasets.mockResolvedValue([{name: 'production'}, {name: 'staging'}])

    const {error} = await testCommand(DisableBackupCommand, ['nonexistent'], {
      mocks: defaultMocks,
    })

    expect(error?.message).toContain("Dataset 'nonexistent' not found")
    expect(error?.message).toContain('Available datasets: production, staging')
    expect(error?.oclif?.exit).toBe(1)
  })
})
