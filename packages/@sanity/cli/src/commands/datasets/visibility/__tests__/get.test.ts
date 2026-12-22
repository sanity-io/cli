import {getProjectCliClient, NonInteractiveError} from '@sanity/cli-core'
import {exitCodes} from '@sanity/cli-core/ExitCodes'
import {testCommand} from '@sanity/cli-test'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {DatasetVisibilityGetCommand} from '../get.js'

vi.mock('../../../../prompts/promptForProject.js', () => ({
  promptForProject: vi.fn().mockRejectedValue(new NonInteractiveError('select')),
}))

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

const {getCheckoutBlueprint, hasBlueprintConfig} = vi.hoisted(() => ({
  getCheckoutBlueprint: vi.fn(),
  hasBlueprintConfig: vi.fn(),
}))
vi.mock('../../../../util/checkoutBlueprint.js', () => ({getCheckoutBlueprint, hasBlueprintConfig}))
vi.mock('../../../../services/blueprints.js', () => ({
  getDeployedStack: async () => ({
    resources: [{externalId: 'linked-project:production', type: 'sanity.project.dataset'}],
  }),
}))

const testProjectId = 'test-project'

const defaultMocks = {
  cliConfig: {api: {projectId: testProjectId}},
  projectRoot: {
    directory: '/test/path',
    path: '/test/path/sanity.config.ts',
    type: 'studio' as const,
  },
  token: 'test-token',
}

describe('#dataset:visibility:get', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  test.each([
    {flags: [], projectId: testProjectId},
    {flags: ['--no-blueprints'], projectId: testProjectId},
    {flags: ['--blueprints'], projectId: 'linked-project'},
    {flags: ['--blueprints', '--project', 'explicit-project'], projectId: 'explicit-project'},
  ])('gets dataset visibility from $projectId with $flags', async ({flags, projectId}) => {
    hasBlueprintConfig.mockReturnValue(true)
    getCheckoutBlueprint.mockReturnValue({
      directory: '/test/path',
      scopeId: 'linked-project',
      scopeType: 'project',
      stackId: 'ST-checkout',
    })
    mockListDatasets.mockResolvedValue([{aclMode: 'private', name: 'my-dataset'}] as never)

    const {error, stdout} = await testCommand(
      DatasetVisibilityGetCommand,
      ['my-dataset', ...flags],
      {
        mocks: defaultMocks,
      },
    )

    expect(error).toBeUndefined()
    expect(stdout).toContain('private')
    expect(getProjectCliClient).toHaveBeenCalledWith(expect.objectContaining({projectId}))
  })

  test('shows error when dataset is not found', async () => {
    mockListDatasets.mockResolvedValue([{aclMode: 'public', name: 'other-dataset'}] as never)

    const {error} = await testCommand(DatasetVisibilityGetCommand, ['not-found'], {
      mocks: defaultMocks,
    })

    expect(error?.message).toContain('Dataset not found: not-found')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('shows error for invalid dataset name', async () => {
    const invalidDatasetName = 'invalid-dataset-name!'

    const {error} = await testCommand(DatasetVisibilityGetCommand, [invalidDatasetName], {
      mocks: defaultMocks,
    })

    expect(error?.message).toContain('Dataset name must only contain')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
  })

  test('shows error when no project ID is available', async () => {
    const {error} = await testCommand(DatasetVisibilityGetCommand, ['my-dataset'], {
      mocks: {
        ...defaultMocks,
        cliConfig: {api: {projectId: undefined}},
      },
    })

    expect(error?.message).toContain('Unable to determine project ID')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('handles error when listing datasets', async () => {
    mockListDatasets.mockRejectedValue(new Error('Network error'))

    const {error} = await testCommand(DatasetVisibilityGetCommand, ['my-dataset'], {
      mocks: defaultMocks,
    })

    expect(error?.message).toContain('Failed to list datasets')
    expect(error?.oclif?.exit).toBe(1)
  })
})
