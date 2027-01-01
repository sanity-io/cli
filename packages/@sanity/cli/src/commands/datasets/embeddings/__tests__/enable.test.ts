import {exitCodes} from '@sanity/cli-core/ExitCodes'
import {select} from '@sanity/cli-core/ux'
import {testCommand} from '@sanity/cli-test'
import {cleanAll, pendingMocks} from 'nock'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {hasBlueprintConfig} from '../../../../util/checkoutBlueprint.js'
import {DatasetEmbeddingsEnableCommand} from '../enable.js'

const mockListDatasets = vi.hoisted(() => vi.fn())
const mockGetEmbeddingsSettings = vi.hoisted(() => vi.fn())
const mockEditEmbeddingsSettings = vi.hoisted(() => vi.fn())

vi.mock('../../../../util/checkoutBlueprint.js', () => ({hasBlueprintConfig: vi.fn()}))

vi.mock('@sanity/cli-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sanity/cli-core')>()
  return {
    ...actual,
    getProjectCliClient: vi.fn().mockResolvedValue({
      datasets: {
        editEmbeddingsSettings: mockEditEmbeddingsSettings,
        getEmbeddingsSettings: mockGetEmbeddingsSettings,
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
    spinner: () => ({
      fail: vi.fn().mockReturnThis(),
      start: vi.fn().mockReturnThis(),
      succeed: vi.fn().mockReturnThis(),
      set text(_: string) {},
    }),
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

describe('#dataset:embeddings:enable', () => {
  afterEach(() => {
    const pending = pendingMocks()
    cleanAll()
    vi.clearAllMocks()
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    expect(pending, 'pending mocks').toEqual([])
  })

  test('blocks direct changes with a complete target in Blueprints mode', async () => {
    vi.mocked(hasBlueprintConfig).mockReturnValue(true)

    const {error} = await testCommand(
      DatasetEmbeddingsEnableCommand,
      ['production', '--blueprints', '--project', testProjectId],
      {mocks: defaultMocks},
    )

    expect(error?.message).toContain('--no-blueprints')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    expect(mockListDatasets).not.toHaveBeenCalled()
    expect(mockEditEmbeddingsSettings).not.toHaveBeenCalled()
  })

  test('changes the settings when explicitly opting out of Blueprints mode', async () => {
    vi.stubEnv('SANITY_CLI_BLUEPRINTS_ENABLED', 'true')
    vi.mocked(hasBlueprintConfig).mockReturnValue(true)
    mockListDatasets.mockResolvedValue([{name: 'production'}])
    mockEditEmbeddingsSettings.mockResolvedValue(undefined)

    const {error, stdout} = await testCommand(
      DatasetEmbeddingsEnableCommand,
      ['production', '--no-blueprints'],
      {mocks: defaultMocks},
    )

    expect(error).toBeUndefined()
    expect(stdout).toContain('Embeddings enabled for dataset production')
    expect(mockEditEmbeddingsSettings).toHaveBeenCalledWith('production', {enabled: true})
  })

  test('should enable embeddings for specified dataset', async () => {
    mockListDatasets.mockResolvedValue([{name: 'production'}])
    mockEditEmbeddingsSettings.mockResolvedValue(undefined)

    const {stdout} = await testCommand(DatasetEmbeddingsEnableCommand, ['production'], {
      mocks: defaultMocks,
    })

    expect(mockEditEmbeddingsSettings).toHaveBeenCalledWith('production', {enabled: true})
    expect(stdout).toContain('Embeddings enabled for dataset production')
    expect(stdout).toContain('Processing documents in the background')
  })

  test('should pass projection to the API', async () => {
    mockListDatasets.mockResolvedValue([{name: 'production'}])
    mockEditEmbeddingsSettings.mockResolvedValue(undefined)

    const {stdout} = await testCommand(
      DatasetEmbeddingsEnableCommand,
      ['production', '--projection', '{ title, body }'],
      {mocks: defaultMocks},
    )

    expect(mockEditEmbeddingsSettings).toHaveBeenCalledWith('production', {
      enabled: true,
      projection: '{ title, body }',
    })
    expect(stdout).toContain('Projection: { title, body }')
  })

  test('should prompt for dataset when none specified', async () => {
    mockListDatasets.mockResolvedValue([{name: 'production'}, {name: 'staging'}])
    mockEditEmbeddingsSettings.mockResolvedValue(undefined)
    mockSelect.mockResolvedValue('staging')

    const {stdout} = await testCommand(DatasetEmbeddingsEnableCommand, [], {mocks: defaultMocks})

    expect(mockSelect).toHaveBeenCalled()
    expect(stdout).toContain('Embeddings enabled for dataset staging')
  })

  test('should require a dataset without prompting in unattended mode', async () => {
    const {error} = await testCommand(DatasetEmbeddingsEnableCommand, [], {
      mocks: {...defaultMocks, isInteractive: false},
    })

    expect(error?.message).toBe('Dataset name is required. Pass it as the `<dataset>` argument.')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    expect(mockListDatasets).not.toHaveBeenCalled()
    expect(mockSelect).not.toHaveBeenCalled()
  })

  test('--wait should poll until status is ready', async () => {
    vi.spyOn(globalThis, 'setTimeout').mockImplementation((callback: () => void) => {
      callback()
      return 0 as unknown as ReturnType<typeof setTimeout>
    })
    mockListDatasets.mockResolvedValue([{name: 'production'}])
    mockEditEmbeddingsSettings.mockResolvedValue(undefined)
    mockGetEmbeddingsSettings
      .mockResolvedValueOnce({enabled: true, status: 'updating'})
      .mockResolvedValueOnce({enabled: true, status: 'ready'})

    const {stdout} = await testCommand(DatasetEmbeddingsEnableCommand, ['production', '--wait'], {
      mocks: defaultMocks,
    })

    expect(mockGetEmbeddingsSettings).toHaveBeenCalledTimes(2)
    expect(stdout).toContain('Embeddings enabled for dataset production')
  })

  test('--wait should error on unexpected status', async () => {
    vi.spyOn(globalThis, 'setTimeout').mockImplementation((callback: () => void) => {
      callback()
      return 0 as unknown as ReturnType<typeof setTimeout>
    })
    mockListDatasets.mockResolvedValue([{name: 'production'}])
    mockEditEmbeddingsSettings.mockResolvedValue(undefined)
    mockGetEmbeddingsSettings.mockResolvedValueOnce({enabled: true, status: 'failed'})

    const {error} = await testCommand(DatasetEmbeddingsEnableCommand, ['production', '--wait'], {
      mocks: defaultMocks,
    })

    expect(error?.message).toContain('Embeddings entered unexpected status: failed')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('should surface API errors from enable call', async () => {
    mockListDatasets.mockResolvedValue([{name: 'production'}])
    mockEditEmbeddingsSettings.mockRejectedValue(new Error('Forbidden'))

    const {error} = await testCommand(DatasetEmbeddingsEnableCommand, ['production'], {
      mocks: defaultMocks,
    })

    expect(error?.message).toContain('Failed to enable embeddings: Forbidden')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('should reject invalid projection syntax', async () => {
    mockListDatasets.mockResolvedValue([{name: 'production'}])

    const {error} = await testCommand(
      DatasetEmbeddingsEnableCommand,
      ['production', '--projection', '{ title body }'],
      {mocks: defaultMocks},
    )

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('Invalid projection')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
  })

  test('should reject non-projection expression', async () => {
    mockListDatasets.mockResolvedValue([{name: 'production'}])

    const {error} = await testCommand(
      DatasetEmbeddingsEnableCommand,
      ['production', '--projection', '*[_type == "post"]'],
      {mocks: defaultMocks},
    )

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('Invalid projection')
    expect(error?.message).toContain('Expected a GROQ projection')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
  })

  test('should accept complex valid projection', async () => {
    mockListDatasets.mockResolvedValue([{name: 'production'}])
    mockEditEmbeddingsSettings.mockResolvedValue(undefined)

    const projection = '{ "fullName": firstName + " " + lastName, body }'
    const {stdout} = await testCommand(
      DatasetEmbeddingsEnableCommand,
      ['production', '--projection', projection],
      {mocks: defaultMocks},
    )

    expect(mockEditEmbeddingsSettings).toHaveBeenCalledWith('production', {
      enabled: true,
      projection,
    })
    expect(stdout).toContain(`Projection: ${projection}`)
  })

  test('should error when specified dataset does not exist', async () => {
    mockListDatasets.mockResolvedValue([{name: 'production'}, {name: 'staging'}])

    const {error} = await testCommand(DatasetEmbeddingsEnableCommand, ['nonexistent'], {
      mocks: defaultMocks,
    })

    expect(error?.message).toContain("Dataset 'nonexistent' not found")
    expect(error?.oclif?.exit).toBe(1)
  })
})
