import {exitCodes} from '@sanity/cli-core/ExitCodes'
import {select} from '@sanity/cli-core/ux'
import {createTestClient, mockApi, testCommand} from '@sanity/cli-test'
import {cleanAll, pendingMocks} from 'nock'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {DATASET_API_VERSION} from '../../../../services/datasets.js'
import {PROJECT_FEATURES_API_VERSION} from '../../../../services/getProjectFeatures.js'
import {CreateAliasCommand} from '../create.js'

vi.mock('../../../../prompts/promptForProject.js', async () => {
  const {NonInteractiveError} = await import('@sanity/cli-core')
  return {promptForProject: vi.fn().mockRejectedValue(new NonInteractiveError('select'))}
})

const {getCheckoutBlueprint, hasBlueprintConfig} = vi.hoisted(() => ({
  getCheckoutBlueprint: vi.fn(),
  hasBlueprintConfig: vi.fn(),
}))
vi.mock('../../../../services/blueprints.js', () => ({
  getDeployedStack: async () => ({
    resources: [{externalId: 'linked-project:production', type: 'sanity.project.dataset'}],
  }),
}))

vi.mock('../../../../util/checkoutBlueprint.js', () => ({getCheckoutBlueprint, hasBlueprintConfig}))

const mockListDatasets = vi.hoisted(() => vi.fn())
const testProjectId = vi.hoisted(() => 'test-project')
const testToken = vi.hoisted(() => 'test-token')

vi.mock('@sanity/cli-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sanity/cli-core')>()
  return {
    ...actual,
    getProjectCliClient: vi.fn(async ({projectId}: {projectId: string}) => ({
      datasets: {
        list: mockListDatasets,
      } as never,
      request: createTestClient({apiVersion: 'v2025-09-16', projectId, token: testToken}).request,
    })),
  }
})

vi.mock('@sanity/cli-core/ux', async () => {
  const actual = await vi.importActual<typeof import('@sanity/cli-core/ux')>('@sanity/cli-core/ux')
  return {
    ...actual,
    select: vi.fn(),
  }
})

const defaultMocks = {
  cliConfig: {api: {projectId: testProjectId}},
  isInteractive: true,
  projectRoot: {
    directory: '/test/path',
    path: '/test/path/sanity.config.ts',
    type: 'studio' as const,
  },
  token: testToken,
}

const mockSelect = vi.mocked(select)

describe('#dataset:alias:create', () => {
  afterEach(() => {
    vi.clearAllMocks()
    const pending = pendingMocks()
    cleanAll()
    expect(pending, 'pending mocks').toEqual([])
  })

  test.each([
    ['test-alias', 'without ~ prefix'],
    ['~test-alias', 'with ~ prefix'],
  ])('creates alias with valid arguments: %s (%s)', async (aliasInput) => {
    mockListDatasets.mockResolvedValue([{name: 'production'} as never])

    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      method: 'get',
      projectId: testProjectId,
      uri: `/features`,
    }).reply(200, ['advancedDatasetManagement'])

    mockApi({
      apiVersion: DATASET_API_VERSION,
      method: 'get',
      projectId: testProjectId,
      uri: `/aliases`,
    }).reply(200, [])

    mockApi({
      apiVersion: DATASET_API_VERSION,
      method: 'put',
      projectId: testProjectId,
      uri: `/aliases/test-alias`,
    }).reply(200, {aliasName: 'test-alias', datasetName: 'production'})

    const {stdout} = await testCommand(CreateAliasCommand, [aliasInput, 'production'], {
      mocks: defaultMocks,
    })

    expect(stdout).toContain(
      'Dataset alias ~test-alias created and linked to production successfully',
    )
  })

  test('creates the alias in the linked project in Blueprints mode', async () => {
    hasBlueprintConfig.mockReturnValueOnce(true)
    getCheckoutBlueprint.mockReturnValueOnce({
      directory: '/test/path',
      scopeId: 'linked-project',
      scopeType: 'project',
      stackId: 'ST-checkout',
    })
    mockListDatasets.mockResolvedValue([{name: 'production'}])
    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      projectId: 'linked-project',
      uri: '/features',
    }).reply(200, ['advancedDatasetManagement'])
    mockApi({
      apiVersion: DATASET_API_VERSION,
      projectId: 'linked-project',
      uri: '/aliases',
    }).reply(200, [])
    mockApi({
      apiVersion: DATASET_API_VERSION,
      method: 'put',
      projectId: 'linked-project',
      uri: '/aliases/test-alias',
    }).reply(200, {aliasName: 'test-alias', datasetName: 'production'})

    const {error, stdout} = await testCommand(
      CreateAliasCommand,
      ['test-alias', 'production', '--blueprints'],
      {
        mocks: defaultMocks,
      },
    )

    expect(error).toBeUndefined()
    expect(stdout).toContain('created and linked to production successfully')
  })

  test('creates alias without target dataset', async () => {
    mockListDatasets.mockResolvedValue([])

    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      method: 'get',
      projectId: testProjectId,
      uri: `/features`,
    }).reply(200, ['advancedDatasetManagement'])

    mockApi({
      apiVersion: DATASET_API_VERSION,
      method: 'get',
      projectId: testProjectId,
      uri: `/aliases`,
    }).reply(200, [])

    mockApi({
      apiVersion: DATASET_API_VERSION,
      method: 'put',
      projectId: testProjectId,
      uri: `/aliases/test-alias`,
    }).reply(200, {aliasName: 'test-alias', datasetName: null})

    const {stdout} = await testCommand(CreateAliasCommand, ['test-alias'], {mocks: defaultMocks})

    expect(stdout).toContain('Dataset alias ~test-alias created successfully')
  })

  test('creates an unlinked alias without prompting in unattended mode', async () => {
    mockListDatasets.mockResolvedValue([{name: 'production'} as never])

    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      method: 'get',
      projectId: testProjectId,
      uri: `/features`,
    }).reply(200, ['advancedDatasetManagement'])

    mockApi({
      apiVersion: DATASET_API_VERSION,
      method: 'get',
      projectId: testProjectId,
      uri: `/aliases`,
    }).reply(200, [])

    mockApi({
      apiVersion: DATASET_API_VERSION,
      method: 'put',
      projectId: testProjectId,
      uri: `/aliases/test-alias`,
    }).reply(200, {aliasName: 'test-alias', datasetName: null})

    const {stdout} = await testCommand(CreateAliasCommand, ['test-alias'], {
      mocks: {...defaultMocks, isInteractive: false},
    })

    expect(stdout).toContain('Dataset alias ~test-alias created successfully')
    expect(mockSelect).not.toHaveBeenCalled()
  })

  test('requires an alias name in unattended mode', async () => {
    const {error} = await testCommand(CreateAliasCommand, [], {
      mocks: {...defaultMocks, isInteractive: false},
    })

    expect(error?.message).toBe(
      'Dataset alias name is required. Pass it as the `<aliasName>` argument.',
    )
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    expect(mockListDatasets).not.toHaveBeenCalled()
    expect(mockSelect).not.toHaveBeenCalled()
  })

  test('fails when alias already exists', async () => {
    mockListDatasets.mockResolvedValue([{name: 'production'} as never])

    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      method: 'get',
      projectId: testProjectId,
      uri: `/features`,
    }).reply(200, ['advancedDatasetManagement'])

    mockApi({
      apiVersion: DATASET_API_VERSION,
      method: 'get',
      projectId: testProjectId,
      uri: `/aliases`,
    }).reply(200, [{datasetName: 'production', name: 'existing-alias'}])

    const {error} = await testCommand(CreateAliasCommand, ['existing-alias', 'production'], {
      mocks: defaultMocks,
    })

    expect(error?.message).toContain('Dataset alias "~existing-alias" already exists')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('fails when project lacks advanced dataset management feature', async () => {
    mockListDatasets.mockResolvedValue([{name: 'production'} as never])

    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      method: 'get',
      projectId: testProjectId,
      uri: `/features`,
    }).reply(200, [])

    const {error} = await testCommand(CreateAliasCommand, ['test-alias', 'production'], {
      mocks: defaultMocks,
    })

    expect(error?.message).toContain('This project cannot create a dataset alias')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('fails when target dataset does not exist', async () => {
    mockListDatasets.mockResolvedValue([{name: 'production'} as never])

    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      method: 'get',
      projectId: testProjectId,
      uri: `/features`,
    }).reply(200, ['advancedDatasetManagement'])

    mockApi({
      apiVersion: DATASET_API_VERSION,
      method: 'get',
      projectId: testProjectId,
      uri: `/aliases`,
    }).reply(200, [])

    const {error} = await testCommand(CreateAliasCommand, ['test-alias', 'nonexistent'], {
      mocks: defaultMocks,
    })

    expect(error?.message).toContain('Dataset "nonexistent" does not exist')
    expect(error?.message).toContain('Available datasets: production')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('fails when no project ID available', async () => {
    const {error} = await testCommand(CreateAliasCommand, ['test-alias', 'production'], {
      mocks: {
        ...defaultMocks,
        cliConfig: {api: {}},
      },
    })

    expect(error?.message).toContain('Unable to determine project ID')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('handles API errors gracefully', async () => {
    mockListDatasets.mockResolvedValue([{name: 'production'} as never])

    mockApi({
      apiVersion: PROJECT_FEATURES_API_VERSION,
      method: 'get',
      projectId: testProjectId,
      uri: `/features`,
    }).reply(200, ['advancedDatasetManagement'])

    mockApi({
      apiVersion: DATASET_API_VERSION,
      method: 'get',
      projectId: testProjectId,
      uri: `/aliases`,
    }).reply(200, [])

    mockApi({
      apiVersion: DATASET_API_VERSION,
      method: 'put',
      projectId: testProjectId,
      uri: `/aliases/test-alias`,
    }).reply(500, {error: 'API Error: Network timeout', message: 'API Error: Network timeout'})

    const {error} = await testCommand(CreateAliasCommand, ['test-alias', 'production'], {
      mocks: defaultMocks,
    })

    expect(error?.message).toContain('Dataset alias creation failed: API Error: Network timeout')
    expect(error?.oclif?.exit).toBe(1)
  })

  test.each([
    ['a', 'production', 'Alias name must be at least two characters long'],
    ['test-alias', 'Invalid Dataset', 'Dataset name must be all lowercase characters'],
  ])('fails with invalid input: alias=%s, dataset=%s', async (alias, dataset, expectedError) => {
    const {error} = await testCommand(CreateAliasCommand, [alias, dataset], {mocks: defaultMocks})

    expect(error?.message).toContain(expectedError)
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
  })
})
