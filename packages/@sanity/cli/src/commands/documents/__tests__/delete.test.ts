import {ProjectRootNotFoundError} from '@sanity/cli-core'
import {exitCodes} from '@sanity/cli-core/ExitCodes'
import {testCommand} from '@sanity/cli-test'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {DeleteDocumentCommand} from '../delete.js'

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

const {getCheckoutBlueprint, getDeployedStack, hasBlueprintConfig} = vi.hoisted(() => ({
  getCheckoutBlueprint: vi.fn(),
  getDeployedStack: vi.fn(),
  hasBlueprintConfig: vi.fn(),
}))
vi.mock('../../../util/checkoutBlueprint.js', () => ({getCheckoutBlueprint, hasBlueprintConfig}))
vi.mock('../../../services/blueprints.js', () => ({getDeployedStack}))

const mockTransaction = vi.hoisted(() => vi.fn())
const mockGetProjectCliClient = vi.hoisted(() =>
  vi.fn().mockResolvedValue({
    transaction: mockTransaction,
  }),
)

vi.mock('@sanity/cli-core', async () => {
  const actual = await vi.importActual('@sanity/cli-core')
  return {
    ...actual,
    getProjectCliClient: mockGetProjectCliClient,
  }
})

describe('#documents:delete', () => {
  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllEnvs()
  })

  test('deletes a single document successfully', async () => {
    const mockDelete = vi.fn()
    const mockCommit = vi.fn().mockResolvedValue({
      results: [{id: 'test-doc', operation: 'delete'}],
    })

    mockTransaction.mockReturnValue({
      commit: mockCommit,
      delete: mockDelete,
    })

    const {stdout} = await testCommand(DeleteDocumentCommand, ['test-doc'], {
      mocks: defaultMocks,
    })

    expect(stdout).toContain('Deleted 1 document')
    expect(mockDelete).toHaveBeenCalledWith('test-doc')
    expect(mockCommit).toHaveBeenCalled()
  })

  test('deletes from the Classic environment target instead of the configured target', async () => {
    vi.stubEnv('SANITY_CLI_PROJECT_ID', 'environment-project')
    vi.stubEnv('SANITY_CLI_DATASET', 'preview')
    const deleteDocument = vi.fn()
    const commit = vi.fn().mockResolvedValue({results: [{id: 'test-doc', operation: 'delete'}]})
    mockTransaction.mockReturnValue({commit, delete: deleteDocument})

    const {error} = await testCommand(DeleteDocumentCommand, ['test-doc'], {mocks: defaultMocks})

    expect(error).toBeUndefined()
    expect(mockGetProjectCliClient).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({dataset: 'preview', projectId: 'environment-project'}),
    )
    expect(deleteDocument).toHaveBeenCalledExactlyOnceWith('test-doc')
  })

  test('does not start a transaction without an explicit dataset unattended', async () => {
    hasBlueprintConfig.mockReturnValue(true)
    getCheckoutBlueprint.mockReturnValue({
      directory: '/test/path',
      scopeId: 'linked-project',
      scopeType: 'project',
      stackId: 'ST-checkout',
    })
    getDeployedStack.mockResolvedValue({
      resources: [{externalId: 'linked-project:deployed', type: 'sanity.project.dataset'}],
    })

    const {error} = await testCommand(DeleteDocumentCommand, ['test-doc', '--blueprints'], {
      mocks: {...defaultMocks, isInteractive: false},
    })

    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    expect(error?.message).toContain('--dataset <name>')
    expect(mockGetProjectCliClient).not.toHaveBeenCalled()
    expect(mockTransaction).not.toHaveBeenCalled()
  })

  test('deletes a document in the linked Stack dataset', async () => {
    hasBlueprintConfig.mockReturnValue(true)
    getCheckoutBlueprint.mockReturnValue({
      directory: '/test/path',
      scopeId: 'linked-project',
      scopeType: 'project',
      stackId: 'ST-checkout',
    })
    getDeployedStack.mockResolvedValue({
      resources: [{externalId: 'linked-project:deployed', type: 'sanity.project.dataset'}],
    })
    const deleteDocument = vi.fn()
    const commit = vi.fn().mockResolvedValue({results: [{id: 'test-doc', operation: 'delete'}]})
    mockTransaction.mockReturnValue({commit, delete: deleteDocument})

    const {error, stdout} = await testCommand(
      DeleteDocumentCommand,
      ['test-doc', '--blueprints', '--dataset', 'deployed'],
      {
        mocks: defaultMocks,
      },
    )

    expect(error).toBeUndefined()
    expect(stdout).toContain('Deleted 1 document')
    expect(mockGetProjectCliClient).toHaveBeenCalledWith(
      expect.objectContaining({dataset: 'deployed', projectId: 'linked-project'}),
    )
    expect(deleteDocument).toHaveBeenCalledWith('test-doc')
    expect(commit).toHaveBeenCalled()
  })

  test('deletes multiple documents successfully', async () => {
    const mockDelete = vi.fn()
    const mockCommit = vi.fn().mockResolvedValue({
      results: [
        {id: 'doc1', operation: 'delete'},
        {id: 'doc2', operation: 'delete'},
        {id: 'doc3', operation: 'delete'},
      ],
    })

    mockTransaction.mockReturnValue({
      commit: mockCommit,
      delete: mockDelete,
    })

    const {stdout} = await testCommand(DeleteDocumentCommand, ['doc1', 'doc2', 'doc3'], {
      mocks: defaultMocks,
    })

    expect(stdout).toContain('Deleted 3 documents')
    expect(mockDelete).toHaveBeenCalledWith('doc1')
    expect(mockDelete).toHaveBeenCalledWith('doc2')
    expect(mockDelete).toHaveBeenCalledWith('doc3')
    expect(mockCommit).toHaveBeenCalled()
  })

  test('handles documents not found', async () => {
    const mockDelete = vi.fn()
    const mockCommit = vi.fn().mockResolvedValue({
      results: [{id: 'doc1', operation: 'delete'}],
    })
    mockTransaction.mockReturnValue({
      commit: mockCommit,
      delete: mockDelete,
    })

    const {error} = await testCommand(DeleteDocumentCommand, ['doc1', 'nonexistent-doc'], {
      mocks: defaultMocks,
    })

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('Document not found: nonexistent-doc')
    expect(mockDelete).toHaveBeenCalledWith('doc1')
    expect(mockDelete).toHaveBeenCalledWith('nonexistent-doc')
    expect(mockCommit).toHaveBeenCalled()
  })

  test('uses custom dataset when --dataset flag is provided', async () => {
    const mockDelete = vi.fn()
    const mockCommit = vi.fn().mockResolvedValue({
      results: [{id: 'test-doc', operation: 'delete'}],
    })
    mockTransaction.mockReturnValue({
      commit: mockCommit,
      delete: mockDelete,
    })

    await testCommand(DeleteDocumentCommand, ['test-doc', '--dataset', 'staging'], {
      mocks: defaultMocks,
    })

    expect(mockDelete).toHaveBeenCalledWith('test-doc')
    // Verify that the projectApiClient was called with the staging dataset
    expect(mockGetProjectCliClient).toHaveBeenCalledWith(
      expect.objectContaining({
        dataset: 'staging',
        projectId: testProjectId,
      }),
    )
  })

  test('throws error when no dataset is configured and none provided', async () => {
    const {error} = await testCommand(DeleteDocumentCommand, ['test-doc'], {
      mocks: {
        ...defaultMocks,
        cliConfig: {api: {dataset: undefined, projectId: testProjectId}},
      },
    })

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('Dataset is required')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
  })

  test('handles transaction errors gracefully', async () => {
    const mockDelete = vi.fn()
    const mockCommit = vi.fn().mockRejectedValue(new Error('Transaction failed'))
    mockTransaction.mockReturnValue({
      commit: mockCommit,
      delete: mockDelete,
    })

    const {error} = await testCommand(DeleteDocumentCommand, ['test-doc'], {
      mocks: defaultMocks,
    })

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('Failed to delete 1 document: Transaction failed')
    expect(error?.oclif?.exit).toBe(1)
    expect(mockDelete).toHaveBeenCalledWith('test-doc')
  })

  test('requires document ID argument', async () => {
    const {error} = await testCommand(DeleteDocumentCommand, [], {mocks: defaultMocks})

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('Missing 1 required arg')
  })

  test('shows singular message when deleting one document', async () => {
    const mockDelete = vi.fn()
    const mockCommit = vi.fn().mockResolvedValue({
      results: [{id: 'test-doc', operation: 'delete'}],
    })
    mockTransaction.mockReturnValue({
      commit: mockCommit,
      delete: mockDelete,
    })

    const {stdout} = await testCommand(DeleteDocumentCommand, ['test-doc'], {
      mocks: defaultMocks,
    })

    expect(stdout).toContain('Deleted 1 document')
    expect(stdout).not.toContain('documents')
  })

  test('shows plural message when deleting multiple documents', async () => {
    const mockDelete = vi.fn()
    const mockCommit = vi.fn().mockResolvedValue({
      results: [
        {id: 'doc1', operation: 'delete'},
        {id: 'doc2', operation: 'delete'},
      ],
    })
    mockTransaction.mockReturnValue({
      commit: mockCommit,
      delete: mockDelete,
    })

    const {stdout} = await testCommand(DeleteDocumentCommand, ['doc1', 'doc2'], {
      mocks: defaultMocks,
    })

    expect(stdout).toContain('Deleted 2 documents')
  })

  describe('outside project context', () => {
    const noProjectRootMocks = {
      cliConfigError: new ProjectRootNotFoundError('No project root found'),
      token: 'test-token',
    }

    test('works with --project and --dataset flags when no project root', async () => {
      const mockDelete = vi.fn()
      const mockCommit = vi.fn().mockResolvedValue({
        results: [{id: 'test-doc', operation: 'delete'}],
      })
      mockTransaction.mockReturnValue({
        commit: mockCommit,
        delete: mockDelete,
      })

      const {error, stdout} = await testCommand(
        DeleteDocumentCommand,
        ['test-doc', '--project', 'ext-project', '--dataset', 'ext-dataset'],
        {mocks: noProjectRootMocks},
      )

      if (error) throw error
      expect(stdout).toContain('Deleted 1 document')
      expect(mockDelete).toHaveBeenCalledWith('test-doc')
      expect(mockCommit).toHaveBeenCalled()
      expect(mockGetProjectCliClient).toHaveBeenCalledWith(
        expect.objectContaining({
          dataset: 'ext-dataset',
          projectId: 'ext-project',
        }),
      )
    })

    test('errors when no project root with --project but no --dataset', async () => {
      const {error} = await testCommand(
        DeleteDocumentCommand,
        ['test-doc', '--project', 'ext-project'],
        {mocks: noProjectRootMocks},
      )

      expect(error).toBeInstanceOf(Error)
      expect(error?.message).toContain('Dataset is required')
      expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    })
  })
})
