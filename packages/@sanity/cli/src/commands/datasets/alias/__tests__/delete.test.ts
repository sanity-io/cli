import {NonInteractiveError} from '@sanity/cli-core'
import {exitCodes} from '@sanity/cli-core/ExitCodes'
import {input} from '@sanity/cli-core/ux'
import {mockApi, testCommand} from '@sanity/cli-test'
import {cleanAll, pendingMocks} from 'nock'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {DATASET_ALIASES_API_VERSION} from '../../../../services/datasetAliases.js'
import {DeleteAliasCommand} from '../delete.js'

vi.mock('../../../../prompts/promptForProject.js', () => ({
  promptForProject: vi.fn().mockRejectedValue(new NonInteractiveError('select')),
}))

vi.mock('@sanity/cli-core/ux', async () => {
  const actual = await vi.importActual<typeof import('@sanity/cli-core/ux')>('@sanity/cli-core/ux')
  return {
    ...actual,
    input: vi.fn(),
  }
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

const mockInput = vi.mocked(input)

describe('#dataset:alias:delete', () => {
  afterEach(() => {
    vi.clearAllMocks()
    const pending = pendingMocks()
    cleanAll()
    expect(pending, 'pending mocks').toEqual([])
  })

  test.each([
    ['test-alias', 'without ~ prefix'],
    ['~test-alias', 'with ~ prefix'],
  ])('deletes alias with confirmation: %s (%s)', async (aliasInput) => {
    mockApi({
      apiVersion: DATASET_ALIASES_API_VERSION,
      projectId: testProjectId,
      uri: '/aliases',
    }).reply(200, [{datasetName: 'production', name: 'test-alias'}])

    mockApi({
      apiVersion: DATASET_ALIASES_API_VERSION,
      method: 'delete',
      projectId: testProjectId,
      uri: '/aliases/test-alias',
    }).reply(200, {deleted: true})

    mockInput.mockResolvedValueOnce('~test-alias')

    const {stdout} = await testCommand(DeleteAliasCommand, [aliasInput], {
      mocks: defaultMocks,
    })

    expect(stdout).toContain('Dataset alias deleted successfully')
    expect(mockInput).toHaveBeenCalledWith({
      message: expect.stringContaining('This dataset alias is linked to production'),
      validate: expect.any(Function),
    })
  })

  test('deletes the alias in the linked project in Blueprints mode', async () => {
    hasBlueprintConfig.mockReturnValueOnce(true)
    getCheckoutBlueprint.mockReturnValueOnce({
      directory: '/test/path',
      scopeId: 'linked-project',
      scopeType: 'project',
      stackId: 'ST-checkout',
    })
    mockApi({
      apiVersion: DATASET_ALIASES_API_VERSION,
      projectId: 'linked-project',
      uri: '/aliases',
    }).reply(200, [{datasetName: 'production', name: 'test-alias'}])
    mockApi({
      apiVersion: DATASET_ALIASES_API_VERSION,
      method: 'delete',
      projectId: 'linked-project',
      uri: '/aliases/test-alias',
    }).reply(200, {deleted: true})

    const {error, stdout} = await testCommand(
      DeleteAliasCommand,
      ['test-alias', '--force', '--blueprints'],
      {
        mocks: defaultMocks,
      },
    )

    expect(error).toBeUndefined()
    expect(stdout).toContain('Dataset alias deleted successfully')
  })

  test('deletes alias with force flag (skips confirmation)', async () => {
    mockApi({
      apiVersion: DATASET_ALIASES_API_VERSION,
      projectId: testProjectId,
      uri: '/aliases',
    }).reply(200, [{datasetName: 'production', name: 'test-alias'}])

    mockApi({
      apiVersion: DATASET_ALIASES_API_VERSION,
      method: 'delete',
      projectId: testProjectId,
      uri: '/aliases/test-alias',
    }).reply(200, {deleted: true})

    const {stderr, stdout} = await testCommand(DeleteAliasCommand, ['test-alias', '--force'], {
      mocks: defaultMocks,
    })

    expect(stderr).toContain("'--force' used: skipping confirmation")
    expect(stdout).toContain('Dataset alias deleted successfully')
    expect(mockInput).not.toHaveBeenCalled()
  })

  test('requires --force instead of prompting in unattended mode', async () => {
    const {error} = await testCommand(DeleteAliasCommand, ['test-alias'], {
      mocks: {...defaultMocks, isInteractive: false},
    })

    expect(error?.message).toContain('Missing required flag force')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    expect(mockInput).not.toHaveBeenCalled()
  })

  test('deletes unlinked alias with confirmation (different prompt message)', async () => {
    mockApi({
      apiVersion: DATASET_ALIASES_API_VERSION,
      projectId: testProjectId,
      uri: '/aliases',
    }).reply(200, [{datasetName: null, name: 'test-alias'}])

    mockApi({
      apiVersion: DATASET_ALIASES_API_VERSION,
      method: 'delete',
      projectId: testProjectId,
      uri: '/aliases/test-alias',
    }).reply(200, {deleted: true})

    mockInput.mockResolvedValueOnce('~test-alias')

    const {stdout} = await testCommand(DeleteAliasCommand, ['test-alias'], {
      mocks: defaultMocks,
    })

    expect(stdout).toContain('Dataset alias deleted successfully')
    expect(mockInput).toHaveBeenCalledWith({
      message: expect.stringContaining('Are you ABSOLUTELY sure you want to delete'),
      validate: expect.any(Function),
    })
    expect(mockInput.mock.calls[0][0].message).not.toContain('linked to')
  })

  test('validate accepts correct alias name with and without ~ prefix', async () => {
    mockApi({
      apiVersion: DATASET_ALIASES_API_VERSION,
      projectId: testProjectId,
      uri: '/aliases',
    }).reply(200, [{datasetName: 'production', name: 'test-alias'}])

    mockApi({
      apiVersion: DATASET_ALIASES_API_VERSION,
      method: 'delete',
      projectId: testProjectId,
      uri: '/aliases/test-alias',
    }).reply(200, {deleted: true})

    mockInput.mockResolvedValueOnce('test-alias')

    await testCommand(DeleteAliasCommand, ['test-alias'], {
      mocks: defaultMocks,
    })

    const {validate} = mockInput.mock.calls[0][0]
    if (!validate) throw new Error('validate not provided to input()')

    expect(validate('test-alias')).toBe(true)
    expect(validate('~test-alias')).toBe(true)
    expect(validate('wrong-name')).toContain('Incorrect dataset alias name')
    expect(validate('  test-alias  ')).toBe(true)
  })

  test('fails when alias does not exist', async () => {
    mockApi({
      apiVersion: DATASET_ALIASES_API_VERSION,
      projectId: testProjectId,
      uri: '/aliases',
    }).reply(200, [{datasetName: 'production', name: 'other-alias'}])

    const {error} = await testCommand(DeleteAliasCommand, ['nonexistent'], {
      mocks: defaultMocks,
    })

    expect(error?.message).toContain('Dataset alias "~nonexistent" does not exist')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('fails with invalid alias name', async () => {
    const {error} = await testCommand(DeleteAliasCommand, ['a'], {
      mocks: defaultMocks,
    })

    expect(error?.message).toContain('Alias name must be at least two characters long')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
  })

  test('fails when no project ID available', async () => {
    const {error} = await testCommand(DeleteAliasCommand, ['test-alias'], {
      mocks: {
        ...defaultMocks,
        cliConfig: {api: {}},
      },
    })

    expect(error?.message).toContain('Unable to determine project ID')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('handles API errors gracefully', async () => {
    mockApi({
      apiVersion: DATASET_ALIASES_API_VERSION,
      projectId: testProjectId,
      uri: '/aliases',
    }).reply(200, [{datasetName: 'production', name: 'test-alias'}])

    mockApi({
      apiVersion: DATASET_ALIASES_API_VERSION,
      method: 'delete',
      projectId: testProjectId,
      uri: '/aliases/test-alias',
    }).reply(500, {message: 'API Error: Network timeout'})

    mockInput.mockResolvedValueOnce('~test-alias')

    const {error} = await testCommand(DeleteAliasCommand, ['test-alias'], {
      mocks: defaultMocks,
    })

    expect(error?.message).toContain('Dataset alias deletion failed: API Error: Network timeout')
    expect(error?.oclif?.exit).toBe(1)
  })
})
