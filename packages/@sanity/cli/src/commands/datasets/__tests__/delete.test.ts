import {CLIError} from '@oclif/core/errors'
import {exitCodes} from '@sanity/cli-core/ExitCodes'
import {input} from '@sanity/cli-core/ux'
import {testCommand} from '@sanity/cli-test'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {httpError} from '../../../../test/helpers/httpError.js'
import {DeleteDatasetCommand} from '../delete.js'

const mockDeleteDataset = vi.hoisted(() => vi.fn())
const mockGetProjectById = vi.hoisted(() => vi.fn())

vi.mock('@sanity/cli-core', async () => {
  const actual = await vi.importActual('@sanity/cli-core')
  return {
    ...actual,
    getProjectCliClient: vi.fn().mockResolvedValue({
      datasets: {
        delete: mockDeleteDataset,
      } as never,
      projects: {
        getById: mockGetProjectById,
      } as never,
    }),
  }
})

vi.mock('@sanity/cli-core/ux', async () => {
  const actual = await vi.importActual<typeof import('@sanity/cli-core/ux')>('@sanity/cli-core/ux')
  return {
    ...actual,
    input: vi.fn(),
  }
})

vi.mock('../../../prompts/promptForProject.js', async () => {
  const {NonInteractiveError} =
    await vi.importActual<typeof import('@sanity/cli-core')>('@sanity/cli-core')
  return {
    promptForProject: vi.fn().mockRejectedValue(new NonInteractiveError('select')),
  }
})

const {assertDatasetDeletionAllowed} = vi.hoisted(() => ({
  assertDatasetDeletionAllowed: vi.fn(),
}))
vi.mock('../../../actions/dataset/blueprintDeletion.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../actions/dataset/blueprintDeletion.js')>()),
  assertDatasetDeletionAllowed,
}))

const TEST_DATASET_NAME = 'test-dataset'
const TEST_PROJECT_NAME = 'Test Project'
const TEST_PROJECT_ID = 'test-project'

const defaultMocks = {
  cliConfig: {api: {projectId: TEST_PROJECT_ID}},
  isInteractive: true,
  projectRoot: {
    directory: '/test/path',
    path: '/test/path/sanity.config.ts',
    type: 'studio' as const,
  },
  token: 'test-token',
}

const mockInput = vi.mocked(input)

describe('#dataset:delete', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  test('deletes dataset with --force flag', async () => {
    mockDeleteDataset.mockResolvedValue(undefined)

    const {stderr, stdout} = await testCommand(
      DeleteDatasetCommand,
      [TEST_DATASET_NAME, '--force'],
      {
        mocks: defaultMocks,
      },
    )
    expect(stderr).toContain(`--force' used: skipping confirmation, deleting dataset`)
    expect(stdout).toBe('Dataset deleted successfully\n')
    expect(assertDatasetDeletionAllowed).not.toHaveBeenCalled()
  })

  test('refuses to delete a managed dataset before confirmation or a delete request', async () => {
    assertDatasetDeletionAllowed.mockRejectedValueOnce(
      new CLIError('Blueprint Stack "Linked Stack" manages dataset "test-dataset".', {exit: 2}),
    )
    const {error, stderr} = await testCommand(
      DeleteDatasetCommand,
      [TEST_DATASET_NAME, '--with-blueprints', '--project', 'explicit', '--force'],
      {mocks: {...defaultMocks, isInteractive: false}},
    )

    expect(error?.message).toContain('Blueprint Stack "Linked Stack" manages dataset')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    expect(stderr).not.toContain('skipping confirmation')
    expect(assertDatasetDeletionAllowed).toHaveBeenCalledExactlyOnceWith(
      'explicit',
      TEST_DATASET_NAME,
    )
    expect(mockInput).not.toHaveBeenCalled()
    expect(mockDeleteDataset).not.toHaveBeenCalled()
  })

  test('gives Blueprint guidance when the dataset service refuses a managed deletion', async () => {
    mockDeleteDataset.mockRejectedValueOnce(
      httpError(403, 'Managed resource', {errorCode: 'RESOURCE_MANAGED'}),
    )
    const {error} = await testCommand(
      DeleteDatasetCommand,
      [TEST_DATASET_NAME, '--with-blueprints', '--project', 'explicit', '--force'],
      {mocks: {...defaultMocks, isInteractive: false}},
    )

    expect(error?.message).toContain('A Blueprint manages dataset "test-dataset"')
    expect(error?.message).toContain('sanity blueprints plan')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
  })

  test('stops a fully specified deletion when Blueprint ownership cannot be verified', async () => {
    assertDatasetDeletionAllowed.mockRejectedValueOnce(
      new CLIError('Could not check Blueprint ownership of dataset "test-dataset".', {
        exit: exitCodes.RUNTIME_ERROR,
      }),
    )

    const {error, stderr} = await testCommand(
      DeleteDatasetCommand,
      [TEST_DATASET_NAME, '--with-blueprints', '--project', 'explicit', '--force'],
      {mocks: {...defaultMocks, isInteractive: false}},
    )

    expect(error?.message).toContain('Could not check Blueprint ownership')
    expect(error?.oclif?.exit).toBe(exitCodes.RUNTIME_ERROR)
    expect(stderr).not.toContain('skipping confirmation')
    expect(assertDatasetDeletionAllowed).toHaveBeenCalledExactlyOnceWith(
      'explicit',
      TEST_DATASET_NAME,
    )
    expect(mockInput).not.toHaveBeenCalled()
    expect(mockDeleteDataset).not.toHaveBeenCalled()
  })

  test('deletes dataset with confirmation prompt and validates input', async () => {
    mockInput.mockResolvedValue(TEST_DATASET_NAME)
    mockGetProjectById.mockResolvedValue({
      displayName: TEST_PROJECT_NAME,
      id: TEST_PROJECT_ID,
    } as never)
    mockDeleteDataset.mockResolvedValue(undefined)

    const {stdout} = await testCommand(DeleteDatasetCommand, [TEST_DATASET_NAME], {
      mocks: defaultMocks,
    })

    expect(stdout).toContain(
      `Deleting dataset "${TEST_DATASET_NAME}" from project "${TEST_PROJECT_NAME} (${TEST_PROJECT_ID})"`,
    )
    expect(stdout).toContain('Dataset deleted successfully\n')
    expect(mockInput).toHaveBeenCalledWith({
      message: `Delete dataset "${TEST_DATASET_NAME}"?\n  Type the dataset name to confirm:`,
      validate: expect.any(Function),
    })
    const validate = mockInput.mock.calls[0]?.[0].validate
    expect(await validate?.(TEST_DATASET_NAME)).toBe(true)
    expect(await validate?.('wrong-dataset')).toBe(
      `Dataset name doesn't match. Enter "${TEST_DATASET_NAME}" or press Ctrl+C to cancel.`,
    )
  })

  test('requires --force in unattended mode', async () => {
    const {error} = await testCommand(DeleteDatasetCommand, [TEST_DATASET_NAME], {
      mocks: {...defaultMocks, isInteractive: false},
    })

    expect(error?.message).toContain('Missing required flag force')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    expect(mockInput).not.toHaveBeenCalled()
    expect(mockDeleteDataset).not.toHaveBeenCalled()
  })

  test('throws error for empty dataset name', async () => {
    const {error: commandError} = await testCommand(DeleteDatasetCommand, ['', '--force'], {
      mocks: defaultMocks,
    })
    expect(commandError?.message).toBe('Dataset name is missing')
    expect(commandError?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
  })

  test.each([
    {desc: 'no project ID is found', projectId: undefined},
    {desc: 'project ID is empty string', projectId: ''},
  ])('throws error when $desc', async ({projectId}) => {
    const {error} = await testCommand(DeleteDatasetCommand, [TEST_DATASET_NAME, '--force'], {
      mocks: {
        ...defaultMocks,
        cliConfig: {api: {projectId}},
      },
    })
    expect(error?.message).toContain('Unable to determine project ID')
    expect(error?.oclif?.exit).toBe(1)
  })

  test.each([
    {desc: 'when deleting dataset', message: 'Internal Server Error', statusCode: 500},
    {desc: 'with 404 error when deleting dataset', message: 'Dataset not found', statusCode: 404},
    {desc: 'with 403 error when deleting dataset', message: 'Forbidden', statusCode: 403},
  ])('handles API error $desc', async ({message, statusCode}) => {
    const deleteError = new Error(message)
    Object.assign(deleteError, {statusCode})
    mockDeleteDataset.mockRejectedValue(deleteError)

    const {error} = await testCommand(DeleteDatasetCommand, [TEST_DATASET_NAME, '--force'], {
      mocks: defaultMocks,
    })
    expect(error?.message).toContain('Dataset deletion failed')
    expect(error?.message).toContain(message)
    expect(error?.oclif?.exit).toBe(1)
  })

  test('handles network errors when deleting dataset', async () => {
    mockDeleteDataset.mockRejectedValue(new Error('Network error'))

    const {error} = await testCommand(DeleteDatasetCommand, [TEST_DATASET_NAME, '--force'], {
      mocks: defaultMocks,
    })
    expect(error?.message).toContain('Dataset deletion failed')
    expect(error?.message).toContain('Network error')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('handles API client creation errors', async () => {
    mockDeleteDataset.mockRejectedValue(new Error('Failed to create client'))

    const {error} = await testCommand(DeleteDatasetCommand, [TEST_DATASET_NAME, '--force'], {
      mocks: defaultMocks,
    })
    expect(error?.message).toContain('Dataset deletion failed')
    expect(error?.message).toContain('Failed to create client')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('handles user cancellation during confirmation', async () => {
    mockGetProjectById.mockResolvedValue({
      displayName: TEST_PROJECT_NAME,
      id: TEST_PROJECT_ID,
    } as never)
    mockInput.mockRejectedValue(new Error('User cancelled'))

    const {error} = await testCommand(DeleteDatasetCommand, [TEST_DATASET_NAME], {
      mocks: defaultMocks,
    })

    expect(error?.message).toBe('User cancelled')
    expect(error?.oclif?.exit).toBeUndefined()
  })

  test('handles project retrieval error', async () => {
    mockGetProjectById.mockRejectedValue(new Error('Project Error'))

    const {error} = await testCommand(DeleteDatasetCommand, [TEST_DATASET_NAME], {
      mocks: defaultMocks,
    })

    expect(error?.message).toContain('Project retrieval failed: Project Error')
    expect(error?.oclif?.exit).toBe(1)
  })
})
