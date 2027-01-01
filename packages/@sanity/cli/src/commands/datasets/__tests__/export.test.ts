import fs from 'node:fs/promises'
import {gunzipSync, gzipSync} from 'node:zlib'

import {
  type CliConfig,
  getProjectCliClient,
  NotFoundError,
  ProjectRootNotFoundError,
} from '@sanity/cli-core'
import {exitCodes} from '@sanity/cli-core/ExitCodes'
import {input, select} from '@sanity/cli-core/ux'
import {testCommand} from '@sanity/cli-test'
import {exportDataset, type ExportResult} from '@sanity/export'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {promptForProject} from '../../../prompts/promptForProject.js'
import {DatasetExportCommand} from '../export.js'

vi.mock('@sanity/export', () => ({
  exportDataset: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('@sanity/cli-core/ux', async () => {
  const actual = await vi.importActual<typeof import('@sanity/cli-core/ux')>('@sanity/cli-core/ux')
  return {
    ...actual,
    input: vi.fn(),
    select: vi.fn(),
  }
})

vi.mock('node:fs/promises', () => ({
  default: {
    mkdir: vi.fn().mockResolvedValue(undefined),
    stat: vi.fn(),
  },
}))

vi.mock('@sanity/cli-core', async () => {
  const actual = await vi.importActual('@sanity/cli-core')
  return {
    ...actual,
    getProjectCliClient: vi.fn(),
  }
})

vi.mock('../../../prompts/promptForProject.js', async () => {
  const {NonInteractiveError} =
    await vi.importActual<typeof import('@sanity/cli-core')>('@sanity/cli-core')
  return {
    promptForProject: vi.fn().mockRejectedValue(new NonInteractiveError('select')),
  }
})

const {getCheckoutBlueprint, getDeployedStack, hasBlueprintConfig} = vi.hoisted(() => ({
  getCheckoutBlueprint: vi.fn(),
  getDeployedStack: vi.fn(),
  hasBlueprintConfig: vi.fn(),
}))
vi.mock('../../../util/checkoutBlueprint.js', () => ({getCheckoutBlueprint, hasBlueprintConfig}))
vi.mock('../../../services/blueprints.js', () => ({getDeployedStack}))
vi.mock('../../../services/projects.js', () => ({projectExists: async () => true}))

const mockExportDataset = vi.mocked(exportDataset)
const mockInput = vi.mocked(input)
const mockSelect = vi.mocked(select)
const mockFs = vi.mocked(fs)
const mockGetProjectCliClient = vi.mocked(getProjectCliClient)
const mockPromptForProject = vi.mocked(promptForProject)

const TEST_CONFIG = {
  DATASET: 'production',
  PROJECT_ID: 'test-project',
} as const

const TEST_OUTPUTS = {
  EXISTING: 'existing.tar.gz',
  SUBDIR: 'subdir/output.tar.gz',
  TAR_GZ: 'output.tar.gz',
} as const

const ERROR_MESSAGES = {
  ALREADY_EXISTS: 'already exists',
  DATASET_NOT_FOUND: 'Dataset with name',
  EXPORT_FAILED: 'Export failed',
  USE_OVERWRITE: '--overwrite',
} as const

const defaultMocks = {
  cliConfig: {api: {dataset: TEST_CONFIG.DATASET, projectId: TEST_CONFIG.PROJECT_ID}},
  isInteractive: true,
  projectRoot: {
    directory: '/test/path',
    path: '/test/path/sanity.config.ts',
    type: 'studio' as const,
  },
  token: 'test-token',
}

interface TestContextOptions {
  dataset?: string | null
  datasets?: Array<{name: string}>
  fileExists?: boolean
  inputValue?: string
  isFile?: boolean
  projectId?: string
  selectValue?: string
}

const createTestContext = (overrides: TestContextOptions = {}) => {
  const defaults = {
    dataset: TEST_CONFIG.DATASET,
    datasets: [{name: 'production'}, {name: 'staging'}],
    fileExists: false,
    isFile: true,
    projectId: TEST_CONFIG.PROJECT_ID,
  }

  const context = {...defaults, ...overrides}

  // Setup file system
  if (context.fileExists) {
    mockFs.stat.mockResolvedValue({
      isFile: () => context.isFile,
    } as never)
  } else {
    mockFs.stat.mockRejectedValue(new Error('File not found'))
  }

  // Setup select if provided
  if (context.selectValue) {
    mockSelect.mockResolvedValueOnce(context.selectValue)
  }

  // Setup input if provided
  if (context.inputValue) {
    mockInput.mockResolvedValueOnce(context.inputValue)
  }

  const apiConfig: CliConfig['api'] = {projectId: context.projectId}
  if (context.dataset) apiConfig.dataset = context.dataset

  mockGetProjectCliClient.mockResolvedValue({
    datasets: {
      list: vi.fn().mockResolvedValue(context.datasets),
    },
  } as never)

  return {
    mocks: {
      ...defaultMocks,
      cliConfig: {api: apiConfig},
    },
  }
}

describe('#dataset:export', () => {
  afterEach(() => {
    vi.clearAllMocks()
    getCheckoutBlueprint.mockReset()
    getDeployedStack.mockReset()
    hasBlueprintConfig.mockReset()
  })

  describe('successful exports', () => {
    test.each([
      {
        args: ['production', TEST_OUTPUTS.TAR_GZ],
        description: 'with specified file',
        expectedPathPattern: /output\.tar\.gz$/,
        shouldShowDetails: true,
      },
      {
        args: ['production'],
        description: 'with auto-generated filename when no destination provided via prompt',
        expectedPathPattern: /custom-output\.tar\.gz$/,
        inputValue: 'custom-output.tar.gz',
        shouldShowDetails: false,
      },
    ])(
      'exports dataset $description',
      async ({args, expectedPathPattern, inputValue, shouldShowDetails}) => {
        const {mocks} = createTestContext({datasets: [{name: 'production'}], inputValue})

        const {stdout} = await testCommand(DatasetExportCommand, args, {mocks})

        expect(mockExportDataset).toHaveBeenCalledWith(
          expect.objectContaining({
            assetConcurrency: 8,
            assets: true,
            client: expect.any(Object),
            compress: true,
            dataset: 'production',
            drafts: true,
            mode: 'stream',
            onProgress: expect.any(Function),
            outputPath: expect.stringMatching(expectedPathPattern),
            raw: false,
            strictAssetVerification: true,
            types: undefined,
          }),
        )

        if (shouldShowDetails) {
          expect(stdout).toContain('projectId: test-project')
          expect(stdout).toContain('dataset: production')
          expect(stdout).toContain('Export finished')
        }
      },
    )

    test('exports to stdout with dash', async () => {
      const {mocks} = createTestContext({datasets: [{name: 'production'}]})

      const payload = '{"_id":"test-document"}\n'
      const gzip = gzipSync(payload)
      mockExportDataset.mockImplementationOnce(async ({onProgress, outputPath}) => {
        onProgress?.({current: 1, step: 'Exporting documents', total: 1})
        if (typeof outputPath !== 'string') outputPath?.write(gzip)
        return {assetCount: 0, documentCount: 1, outputPath: '-'}
      })

      const stdoutChunks: Buffer[] = []
      // The command helper captures text. Keep the original bytes for gunzip.
      using stdoutWrite = vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
        stdoutChunks.push(Buffer.from(chunk))
        return true
      })

      const {error, stderr} = await testCommand(DatasetExportCommand, ['production', '-'], {
        capture: {print: true},
        mocks,
      })
      stdoutWrite.mockRestore()

      expect(error).toBeUndefined()
      expect(mockExportDataset).toHaveBeenCalledWith(
        expect.objectContaining({
          outputPath: process.stdout,
        }),
      )
      expect(gunzipSync(Buffer.concat(stdoutChunks)).toString()).toBe(payload)
      expect(stderr).toContain('projectId: test-project')
      expect(stderr).toContain('dataset: production')
      expect(stderr).toContain('Exporting documents')
      expect(stderr).toContain('Export finished')
    })

    test('prompts for destination when not provided as argument', async () => {
      const {mocks} = createTestContext({
        datasets: [{name: 'production'}],
        inputValue: '/custom/path/export.tar.gz',
      })

      await testCommand(DatasetExportCommand, ['production'], {mocks})

      expect(mockInput).toHaveBeenCalledWith({
        default: expect.stringMatching(/production\.tar\.gz$/),
        message: 'Output path:',
        transformer: expect.any(Function),
        validate: expect.any(Function),
      })

      expect(mockExportDataset).toHaveBeenCalledWith(
        expect.objectContaining({
          outputPath: '/custom/path/export.tar.gz',
        }),
      )
    })
  })

  describe('dataset selection', () => {
    test('prompts for the dataset after project selection when CLI config is absent', async () => {
      const {mocks} = createTestContext({inputValue: 'export.tar.gz', selectValue: 'staging'})
      mockPromptForProject.mockResolvedValueOnce(TEST_CONFIG.PROJECT_ID)

      const {error} = await testCommand(DatasetExportCommand, [], {
        mocks: {...mocks, cliConfigError: new NotFoundError('No CLI config found')},
      })

      expect(error).toBeUndefined()
      expect(mockPromptForProject).toHaveBeenCalledOnce()
      expect(mockExportDataset).toHaveBeenCalledWith(expect.objectContaining({dataset: 'staging'}))
    })

    test('uses the linked Stack dataset and project in Blueprints mode', async () => {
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
      const {mocks} = createTestContext({datasets: [{name: 'production'}, {name: 'deployed'}]})

      const {error} = await testCommand(DatasetExportCommand, ['--blueprints'], {
        mocks: {...mocks, isInteractive: false},
      })

      expect(error).toBeUndefined()
      expect(mockGetProjectCliClient).toHaveBeenCalledWith(
        expect.objectContaining({projectId: 'linked-project'}),
      )
      expect(mockExportDataset).toHaveBeenCalledWith(expect.objectContaining({dataset: 'deployed'}))
      expect(mockSelect).not.toHaveBeenCalled()
    })

    test.each([
      {
        datasets: [],
        reason: 'No deployed dataset found in the linked Stack for this project.',
      },
      {
        datasets: ['production', 'staging'],
        reason: 'Multiple deployed datasets match the linked Stack.',
      },
    ])(
      'suggests the dataset argument when targeting fails: $reason',
      async ({datasets, reason}) => {
        hasBlueprintConfig.mockReturnValue(true)
        getCheckoutBlueprint.mockReturnValueOnce({
          directory: '/test/path',
          scopeId: 'linked-project',
          scopeType: 'project',
          stackId: 'ST-checkout',
        })
        getDeployedStack.mockResolvedValueOnce({
          resources: datasets.map((name) => ({
            externalId: `linked-project:${name}`,
            type: 'sanity.project.dataset',
          })),
        })
        const {mocks} = createTestContext()

        const {error} = await testCommand(
          DatasetExportCommand,
          ['--blueprints', '--project', 'linked-project'],
          {mocks: {...mocks, isInteractive: false}},
        )

        expect(error?.message).toBe(reason + ' Try again with `<name>`.')
        expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
        expect(mockSelect).not.toHaveBeenCalled()
      },
    )

    test('can retry an unlinked Blueprints export with the suggested inputs', async () => {
      hasBlueprintConfig.mockReturnValue(true)
      getCheckoutBlueprint.mockReturnValueOnce(undefined)
      const {mocks} = createTestContext()
      const options = {mocks: {...mocks, isInteractive: false}}

      const {error} = await testCommand(DatasetExportCommand, ['--blueprints'], options)

      expect(error?.message).toContain('Try again with `--project <project-id> <name>`.')
      const retry = await testCommand(
        DatasetExportCommand,
        ['--blueprints', '--project', 'flag-project', 'production'],
        options,
      )

      expect(retry.error).toBeUndefined()
      expect(mockGetProjectCliClient).toHaveBeenCalledWith(
        expect.objectContaining({projectId: 'flag-project'}),
      )
      expect(mockExportDataset).toHaveBeenCalledWith(
        expect.objectContaining({dataset: 'production'}),
      )
    })

    test('prompts for dataset selection when none specified', async () => {
      const {mocks} = createTestContext({
        dataset: null, // No default dataset
        inputValue: 'staging.tar.gz', // Mock destination input
        selectValue: 'staging',
      })

      await testCommand(DatasetExportCommand, [], {mocks})

      expect(mockSelect).toHaveBeenCalledWith({
        choices: [
          {name: 'production', value: 'production'},
          {name: 'staging', value: 'staging'},
        ],
        message: 'Select the dataset name:',
      })
      expect(mockExportDataset).toHaveBeenCalledWith(
        expect.objectContaining({
          dataset: 'staging',
        }),
      )
    })

    test('uses and announces default dataset from config', async () => {
      const {mocks} = createTestContext({
        dataset: 'staging',
        datasets: [{name: 'staging'}],
        inputValue: 'staging.tar.gz', // Mock destination input
      })

      const {stdout} = await testCommand(DatasetExportCommand, [], {mocks})

      expect(stdout).toContain('Using default dataset: staging')
      expect(mockExportDataset).toHaveBeenCalledWith(
        expect.objectContaining({
          dataset: 'staging',
        }),
      )
    })

    test('requires a dataset in unattended mode when no default is configured', async () => {
      const {mocks} = createTestContext({dataset: null})

      const {error} = await testCommand(DatasetExportCommand, [], {
        mocks: {...mocks, isInteractive: false},
      })

      expect(error?.message).toBe('Dataset name is required. Pass it as the `<name>` argument.')
      expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
      expect(mockSelect).not.toHaveBeenCalled()
      expect(mockInput).not.toHaveBeenCalled()
    })

    test('uses the default output path in unattended mode', async () => {
      const {mocks} = createTestContext({datasets: [{name: 'production'}]})

      const {error} = await testCommand(DatasetExportCommand, ['production'], {
        mocks: {...mocks, isInteractive: false},
      })

      expect(error).toBeUndefined()
      expect(mockInput).not.toHaveBeenCalled()
      expect(mockExportDataset).toHaveBeenCalledWith(
        expect.objectContaining({
          outputPath: expect.stringMatching(/production\.tar\.gz$/),
        }),
      )
    })

    test('prompts for dataset when project was selected via prompt outside a project directory', async () => {
      // Simulates: user is outside a project directory, selects project interactively.
      // getCliConfig() throws ProjectRootNotFoundError for both getProjectId and dataset
      // selection — the fix ensures the second throw is silently swallowed and we fall
      // through to promptForDataset instead of surfacing "Failed to select dataset".
      mockPromptForProject.mockResolvedValueOnce(TEST_CONFIG.PROJECT_ID)
      mockGetProjectCliClient.mockResolvedValue({
        datasets: {
          list: vi.fn().mockResolvedValue([{name: 'production'}, {name: 'staging'}]),
        },
      } as never)
      mockSelect.mockResolvedValueOnce('staging')
      mockInput.mockResolvedValueOnce('staging.tar.gz')
      mockFs.stat.mockRejectedValue(new Error('File not found'))

      const {error} = await testCommand(DatasetExportCommand, [], {
        mocks: {
          cliConfigError: new ProjectRootNotFoundError('No project root found'),
          isInteractive: true,
          token: defaultMocks.token,
        },
      })

      expect(error).toBeUndefined()
      expect(mockSelect).toHaveBeenCalledWith(
        expect.objectContaining({message: 'Select the dataset name:'}),
      )
      expect(mockExportDataset).toHaveBeenCalledWith(expect.objectContaining({dataset: 'staging'}))
    })

    test('exports with --project flag and dataset arg when outside project directory', async () => {
      mockGetProjectCliClient.mockResolvedValue({
        datasets: {
          list: vi.fn().mockResolvedValue([{name: 'production'}]),
        },
      } as never)
      mockFs.stat.mockRejectedValue(new Error('File not found'))

      const {error, stdout} = await testCommand(
        DatasetExportCommand,
        ['production', 'output.tar.gz', '--project', 'flag-project'],
        {
          mocks: {
            cliConfigError: new ProjectRootNotFoundError('No project root found'),
            token: defaultMocks.token,
          },
        },
      )

      if (error) throw error
      expect(stdout).toContain('projectId: flag-project')
      expect(stdout).toContain('dataset: production')
      expect(mockExportDataset).toHaveBeenCalledWith(
        expect.objectContaining({dataset: 'production'}),
      )
    })

    test('errors when outside project directory and no --project', async () => {
      const {error} = await testCommand(DatasetExportCommand, ['production', 'output.tar.gz'], {
        mocks: {
          cliConfigError: new ProjectRootNotFoundError('No project root found'),
          token: defaultMocks.token,
        },
      })

      expect(error).toBeInstanceOf(Error)
      expect(error?.message).toContain('Unable to determine project ID')
      expect(error?.oclif?.exit).toBe(1)
    })

    test('validates dataset exists in project', async () => {
      const {mocks} = createTestContext({datasets: [{name: 'production'}]})

      const {error} = await testCommand(DatasetExportCommand, ['staging', TEST_OUTPUTS.TAR_GZ], {
        mocks,
      })

      expect(error?.message).toContain(`${ERROR_MESSAGES.DATASET_NOT_FOUND} "staging" not found`)
      expect(error?.oclif?.exit).toBe(1)
    })
  })

  describe('file operations', () => {
    test('creates parent directory for nested output paths', async () => {
      const {mocks} = createTestContext({datasets: [{name: 'production'}]})

      await testCommand(DatasetExportCommand, ['production', TEST_OUTPUTS.SUBDIR], {mocks})

      expect(mockFs.mkdir).toHaveBeenCalledWith(expect.stringMatching(/subdir$/), {
        recursive: true,
      })
    })

    test('prevents overwrite without flag', async () => {
      const {mocks} = createTestContext({
        datasets: [{name: 'production'}],
        fileExists: true,
      })

      const {error} = await testCommand(
        DatasetExportCommand,
        ['production', TEST_OUTPUTS.EXISTING],
        {mocks},
      )

      expect(error?.message).toContain(ERROR_MESSAGES.ALREADY_EXISTS)
      expect(error?.message).toContain(ERROR_MESSAGES.USE_OVERWRITE)
      expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    })

    test('allows overwrite with flag', async () => {
      const {mocks} = createTestContext({
        datasets: [{name: 'production'}],
        fileExists: true,
      })

      await testCommand(
        DatasetExportCommand,
        ['production', TEST_OUTPUTS.EXISTING, '--overwrite'],
        {mocks},
      )

      expect(mockExportDataset).toHaveBeenCalled()
    })

    test('handles directory creation errors gracefully', async () => {
      const {mocks} = createTestContext({datasets: [{name: 'production'}]})

      // Mock mkdir to throw a permission error
      const permissionError = new Error('Permission denied') as Error & {code: string}
      permissionError.code = 'EACCES'
      mockFs.mkdir.mockRejectedValueOnce(permissionError)

      const {error} = await testCommand(DatasetExportCommand, ['production', TEST_OUTPUTS.SUBDIR], {
        mocks,
      })

      expect(error?.message).toContain('Permission denied: Cannot create directory')
      expect(error?.message).toContain('Please check write permissions')
      expect(error?.oclif?.exit).toBe(1)
    })

    test('handles other directory creation errors gracefully', async () => {
      const {mocks} = createTestContext({datasets: [{name: 'production'}]})

      // Mock mkdir to throw a generic error
      const genericError = new Error('Disk full')
      mockFs.mkdir.mockRejectedValueOnce(genericError)

      const {error} = await testCommand(DatasetExportCommand, ['production', TEST_OUTPUTS.SUBDIR], {
        mocks,
      })

      expect(error?.message).toContain('Failed to create directory')
      expect(error?.message).toContain('Disk full')
      expect(error?.oclif?.exit).toBe(1)
    })
  })

  describe('export options', () => {
    test('sets assets:false when --no-assets flag is used', async () => {
      const {mocks} = createTestContext({datasets: [{name: 'production'}]})

      await testCommand(DatasetExportCommand, ['production', TEST_OUTPUTS.TAR_GZ, '--no-assets'], {
        mocks,
      })

      expect(mockExportDataset).toHaveBeenCalledWith(
        expect.objectContaining({
          assets: false,
        }),
      )
    })

    test('parses comma-separated types with --types flag', async () => {
      const {mocks} = createTestContext({datasets: [{name: 'production'}]})

      await testCommand(
        DatasetExportCommand,
        ['production', TEST_OUTPUTS.TAR_GZ, '--types', 'post,author'],
        {mocks},
      )

      expect(mockExportDataset).toHaveBeenCalledWith(
        expect.objectContaining({
          types: ['post', 'author'],
        }),
      )
    })

    test('sets raw:true when --raw flag is used', async () => {
      const {mocks} = createTestContext({datasets: [{name: 'production'}]})

      await testCommand(DatasetExportCommand, ['production', TEST_OUTPUTS.TAR_GZ, '--raw'], {mocks})

      expect(mockExportDataset).toHaveBeenCalledWith(
        expect.objectContaining({
          raw: true,
        }),
      )
    })

    test('sets strictAssetVerification:false when --no-strict-asset-verification flag is used', async () => {
      const {mocks} = createTestContext({datasets: [{name: 'production'}]})

      await testCommand(
        DatasetExportCommand,
        ['production', TEST_OUTPUTS.TAR_GZ, '--no-strict-asset-verification'],
        {mocks},
      )

      expect(mockExportDataset).toHaveBeenCalledWith(
        expect.objectContaining({
          strictAssetVerification: false,
        }),
      )
    })

    test('sets mode to cursor with --mode flag', async () => {
      const {mocks} = createTestContext({datasets: [{name: 'production'}]})

      await testCommand(
        DatasetExportCommand,
        ['production', TEST_OUTPUTS.TAR_GZ, '--mode', 'cursor'],
        {mocks},
      )

      expect(mockExportDataset).toHaveBeenCalledWith(
        expect.objectContaining({
          mode: 'cursor',
        }),
      )
    })
  })

  describe('error handling', () => {
    test('fails without project ID', async () => {
      const {mocks} = createTestContext({projectId: undefined as never})

      const {error} = await testCommand(DatasetExportCommand, ['production', TEST_OUTPUTS.TAR_GZ], {
        mocks,
      })

      expect(error?.message).toContain('Unable to determine project ID')
      expect(error?.oclif?.exit).toBe(1)
    })

    test('handles cancelled dataset selection gracefully', async () => {
      const {mocks} = createTestContext({
        dataset: null, // No default dataset
      })

      // Mock select to simulate user cancellation (Ctrl+C throws an error)
      mockSelect.mockRejectedValueOnce(new Error('User cancelled'))

      const {error} = await testCommand(DatasetExportCommand, [], {mocks})

      expect(error?.message).toContain('User cancelled')
      expect(error?.oclif?.exit).toBe(1)
    })

    test('handles export errors with detailed error message', async () => {
      const {mocks} = createTestContext({datasets: [{name: 'production'}]})
      const exportError = new Error('Network timeout during export')
      mockExportDataset.mockRejectedValueOnce(exportError)

      const {error} = await testCommand(DatasetExportCommand, ['production', TEST_OUTPUTS.TAR_GZ], {
        mocks,
      })

      expect(error?.message).toBe(`${ERROR_MESSAGES.EXPORT_FAILED}: Network timeout during export`)
      expect(error?.oclif?.exit).toBe(1)
    })

    test('validates dataset name format', async () => {
      const {mocks} = createTestContext({datasets: [{name: 'production'}]})

      const {error} = await testCommand(
        DatasetExportCommand,
        ['INVALID-DATASET', TEST_OUTPUTS.TAR_GZ],
        {mocks},
      )

      expect(error?.message).toContain('lowercase')
      expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    })

    test('handles dataset listing errors gracefully', async () => {
      const listError = new Error('Network error: Unable to connect to API')

      mockGetProjectCliClient.mockResolvedValue({
        datasets: {
          list: vi.fn().mockRejectedValue(listError),
        },
      } as never)

      const {error} = await testCommand(DatasetExportCommand, ['production', TEST_OUTPUTS.TAR_GZ], {
        mocks: defaultMocks,
      })

      expect(error?.message).toContain('Failed to list datasets:')
      expect(error?.message).toContain('Network error: Unable to connect to API')
      expect(error?.oclif?.exit).toBe(1)
    })

    test('handles progress updates correctly', async () => {
      const {mocks} = createTestContext({datasets: [{name: 'production'}]})
      let progressHandler: (progress: {
        current: number
        step: string
        total: number
        update?: boolean
      }) => void

      mockExportDataset.mockImplementationOnce(async (options): Promise<ExportResult> => {
        progressHandler = options.onProgress!
        // Simulate progress updates to test that they don't crash
        progressHandler({current: 10, step: 'Exporting documents...', total: 100})
        progressHandler({current: 5, step: 'Exporting assets...', total: 20})
        progressHandler({current: 10, step: 'Exporting assets...', total: 20, update: true})
        return {
          assetCount: 20,
          documentCount: 100,
          outputPath: '/tmp/export.tar.gz',
        }
      })

      const {stdout} = await testCommand(
        DatasetExportCommand,
        ['production', TEST_OUTPUTS.TAR_GZ],
        {mocks},
      )

      // Verify command completed successfully
      expect(stdout).toContain('Export finished')
      expect(mockExportDataset).toHaveBeenCalled()
    })
  })
})
