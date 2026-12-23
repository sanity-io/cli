import {readdir} from 'node:fs/promises'

import {getProjectCliClient} from '@sanity/cli-core'
import {testCommand} from '@sanity/cli-test'
import {type Migration, UnknownTransactionOutcomeError} from '@sanity/migrate'
import {afterEach, beforeAll, beforeEach, describe, expect, test, vi} from 'vitest'

import {RunMigrationCommand} from '../run.js'

const {getCheckoutBlueprint, getDeployedStack, hasBlueprintConfig} = vi.hoisted(() => ({
  getCheckoutBlueprint: vi.fn(),
  getDeployedStack: vi.fn(),
  hasBlueprintConfig: vi.fn(),
}))
vi.mock('../../../util/checkoutBlueprint.js', () => ({getCheckoutBlueprint, hasBlueprintConfig}))
vi.mock('../../../services/blueprints.js', () => ({getDeployedStack}))

const mocks = vi.hoisted(() => {
  const spinnerInstance = {
    start: vi.fn(),
    stop: vi.fn(),
    stopAndPersist: vi.fn(),
    text: '',
  }
  spinnerInstance.start.mockReturnValue(spinnerInstance)
  spinnerInstance.stop.mockReturnValue(spinnerInstance)
  spinnerInstance.stopAndPersist.mockReturnValue(spinnerInstance)
  return {
    confirm: vi.fn(),
    dryRun: vi.fn(),
    readdir: vi.fn(),
    resolveMigrationScript: vi.fn(),
    run: vi.fn(),
    spinner: vi.fn(() => spinnerInstance),
    spinnerInstance,
  }
})

vi.mock('node:fs/promises', () => ({
  readdir: mocks.readdir,
}))

vi.mock('@sanity/cli-core/ux', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sanity/cli-core/ux')>()
  return {
    ...actual,
    confirm: mocks.confirm,
    spinner: mocks.spinner,
  }
})

const mockProjectRoot = vi.hoisted(() => ({
  directory: '/test/project',
  path: '/test/project/sanity.config.ts',
  type: 'studio' as const,
}))

const defaultMocks = {
  cliConfig: {
    api: {
      projectId: 'test-project',
    },
  },
  projectRoot: mockProjectRoot,
}

vi.mock('@sanity/cli-core', async () => {
  const actual = await vi.importActual('@sanity/cli-core')
  return {
    ...actual,
    getProjectCliClient: vi.fn().mockResolvedValue({
      config: vi.fn().mockReturnValue({
        apiHost: 'https://api.sanity.io',
        apiVersion: 'v2024-01-29',
        dataset: 'production',
        projectId: 'test-project',
        token: 'mock-token',
      }),
    }),
  }
})

vi.mock('@sanity/migrate', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sanity/migrate')>()),
  dryRun: mocks.dryRun,
  run: mocks.run,
}))

vi.mock(import('../../../actions/migration/resolveMigrationScript.js'), async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    resolveMigrationScript: mocks.resolveMigrationScript,
  }
})

const mockConfirm = mocks.confirm
const mockDryRun = mocks.dryRun
const mockReaddir = mocks.readdir
const mockResolveMigrationScript = mocks.resolveMigrationScript
const mockRun = mocks.run
const mockSpinner = mocks.spinnerInstance

describe('#migration:run', () => {
  beforeAll(() => {
    mockReaddir.mockResolvedValue([
      {isDirectory: () => false, name: 'my-migration.js'} as unknown as Awaited<
        ReturnType<typeof readdir>
      >[0],
    ])

    mockResolveMigrationScript.mockResolvedValue([
      {
        absolutePath: '/test/project/migrations/my-migration.js',
        mod: {
          default: {
            documentTypes: ['article'],
            migrate: vi.fn(),
            title: 'My Migration',
          } as Migration,
        },
        relativePath: 'migrations/my-migration.js',
      },
    ])
  })
  beforeEach(() => {
    mockDryRun.mockImplementation(async function* () {
      yield {
        id: 'RDP0avd8MWK480sF2ok0FJ',
        patches: [{op: {type: 'setIfMissing', value: undefined}, path: ['creator']}],
        type: 'patch',
      }
      yield {
        id: 'RDP0avd8MWK480sF2ok0FJ',
        patches: [{op: {type: 'unset'}, path: ['author']}],
        type: 'patch',
      }
    })
  })
  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllEnvs()
    getCheckoutBlueprint.mockReset()
    getDeployedStack.mockReset()
    hasBlueprintConfig.mockReset()
    mockSpinner.text = ''
  })

  test('errors when user only enters projectId flag', async () => {
    const {error} = await testCommand(
      RunMigrationCommand,
      ['my-migration', '--project', 'test-project'],
      {
        mocks: defaultMocks,
      },
    )

    expect(error?.message).toContain(
      'If either --dataset or --project is provided, both must be provided',
    )
    expect(error?.oclif?.exit).toBe(1)
  })

  test('errors when user only enters dataset flag', async () => {
    const {error} = await testCommand(
      RunMigrationCommand,
      ['my-migration', '--dataset', 'production'],
      {
        mocks: defaultMocks,
      },
    )

    expect(error?.message).toContain(
      'If either --dataset or --project is provided, both must be provided',
    )
    expect(error?.oclif?.exit).toBe(1)
  })

  test('errors when no projectId flag is passed or available from config', async () => {
    const {error} = await testCommand(RunMigrationCommand, ['my-migration'], {
      mocks: {
        ...defaultMocks,
        cliConfig: {
          api: {
            dataset: 'production',
            projectId: undefined,
          },
        },
      },
    })

    expect(error?.message).toContain('Unable to determine project ID')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('errors when no dataset flag is passed or available from config', async () => {
    const {error} = await testCommand(RunMigrationCommand, ['my-migration'], {
      mocks: {
        ...defaultMocks,
        cliConfig: {
          api: {
            dataset: undefined,
            projectId: 'test-project',
          },
        },
      },
    })

    expect(error?.message).toContain(
      'sanity.cli.js does not contain a dataset identifier ("api.dataset") and no --dataset option was provided.',
    )
    expect(error?.oclif?.exit).toBe(1)
  })

  test.each(['--project', '--project-id', '-p'])(
    'uses %s and --dataset flags even when cli config has no projectId',
    async (projectFlag) => {
      const {error, stdout} = await testCommand(
        RunMigrationCommand,
        ['my-migration', projectFlag, 'flag-project', '--dataset', 'flag-dataset'],
        {
          mocks: {
            ...defaultMocks,
            // No projectId/dataset resolvable from config — only the flags provide them.
            cliConfig: {api: {}},
          },
        },
      )

      if (error) throw error
      expect(stdout).toContain('Running migration "my-migration" in dry mode')
      expect(mockDryRun).toHaveBeenCalledWith(
        expect.objectContaining({
          api: expect.objectContaining({dataset: 'flag-dataset', projectId: 'flag-project'}),
        }),
        expect.objectContaining({title: 'My Migration'}),
      )
    },
  )

  test.each([
    {args: ['--blueprints'], dataset: 'linked-dataset', projectId: 'linked-project'},
    {
      args: ['--blueprints', '--project', 'flag-project', '--dataset', 'flag-dataset'],
      dataset: 'flag-dataset',
      projectId: 'flag-project',
    },
    {
      args: ['--blueprints', '--project', 'flag-project'],
      dataset: 'environment-dataset',
      environmentDataset: 'environment-dataset',
      projectId: 'flag-project',
    },
    {args: ['--no-blueprints'], dataset: 'classic-dataset', projectId: 'classic-project'},
  ])(
    'dry runs against $projectId/$dataset with $args',
    async ({args, dataset, environmentDataset, projectId}) => {
      vi.stubEnv('SANITY_CLI_DATASET', environmentDataset)
      hasBlueprintConfig.mockReturnValue(true)
      getCheckoutBlueprint.mockReturnValue({
        scopeId: 'linked-project',
        scopeType: 'project',
        stackId: 'ST-checkout',
      })
      getDeployedStack.mockResolvedValue({
        resources: [{externalId: 'linked-project:linked-dataset', type: 'sanity.project.dataset'}],
      })

      const {error} = await testCommand(RunMigrationCommand, ['my-migration', ...args], {
        mocks: {
          ...defaultMocks,
          cliConfig: {api: {dataset: 'classic-dataset', projectId: 'classic-project'}},
        },
      })

      expect(error).toBeUndefined()
      expect(getProjectCliClient).toHaveBeenCalledWith(expect.objectContaining({projectId}))
      expect(mockDryRun).toHaveBeenCalledWith(
        expect.objectContaining({api: expect.objectContaining({dataset, projectId})}),
        expect.objectContaining({title: 'My Migration'}),
      )
    },
  )

  test('confirms and runs a live migration against the Stack target', async () => {
    hasBlueprintConfig.mockReturnValue(true)
    getCheckoutBlueprint.mockReturnValue({
      scopeId: 'linked-project',
      scopeType: 'project',
      stackId: 'ST-checkout',
    })
    getDeployedStack.mockResolvedValue({
      resources: [{externalId: 'linked-project:linked-dataset', type: 'sanity.project.dataset'}],
    })
    mockConfirm.mockResolvedValueOnce(true)
    mockRun.mockResolvedValueOnce(undefined)

    const {error} = await testCommand(
      RunMigrationCommand,
      ['my-migration', '--blueprints', '--no-dry-run'],
      {mocks: defaultMocks},
    )

    expect(error).toBeUndefined()
    expect(mockConfirm).toHaveBeenCalledWith({
      message: expect.stringMatching(/linked-dataset.*linked-project/),
    })
    expect(mockRun).toHaveBeenCalledWith(
      expect.objectContaining({
        api: expect.objectContaining({dataset: 'linked-dataset', projectId: 'linked-project'}),
      }),
      expect.objectContaining({title: 'My Migration'}),
    )
  })

  test('requires a paired explicit target even in Blueprints mode', async () => {
    hasBlueprintConfig.mockReturnValue(true)
    const {error} = await testCommand(
      RunMigrationCommand,
      ['my-migration', '--blueprints', '--dataset', 'flag-dataset'],
      {mocks: defaultMocks},
    )

    expect(error?.message).toContain('both must be provided')
    expect(getDeployedStack).not.toHaveBeenCalled()
    expect(mockDryRun).not.toHaveBeenCalled()
  })

  test('shows warning when user does not provide migration id', async () => {
    const {error, stderr, stdout} = await testCommand(RunMigrationCommand, [], {
      mocks: {
        ...defaultMocks,
        cliConfig: {
          api: {
            dataset: 'production',
            projectId: 'test-project',
          },
        },
      },
    })

    expect(stderr).toContain('Migration ID must be provided')
    expect(stdout).toContain('my-migration')
    expect(stdout).toContain('My Migration')
    expect(stdout).toContain('ID')
    expect(stdout).toContain('Title')
    expect(stdout).toContain('Run `sanity migration run <ID>` to run a migration')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('shows friendly guidance instead of crashing when run without an id and the migrations folder is missing', async () => {
    const enoent = Object.assign(
      new Error("ENOENT: no such file or directory, scandir 'migrations'"),
      {code: 'ENOENT'},
    )
    mockReaddir.mockRejectedValueOnce(enoent)

    const {error, stderr, stdout} = await testCommand(RunMigrationCommand, [], {
      mocks: {
        ...defaultMocks,
        cliConfig: {
          api: {
            dataset: 'production',
            projectId: 'test-project',
          },
        },
      },
    })

    expect(`${stdout}${stderr}`).not.toContain('ENOENT')
    expect(stdout).toContain('sanity migration create')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('lists migrations without an id even when project and dataset are not configured', async () => {
    const {error, stderr, stdout} = await testCommand(RunMigrationCommand, [], {
      mocks: {
        ...defaultMocks,
        // Like `migrations list`, listing should only need a project root.
        cliConfig: {api: {}},
      },
    })

    expect(stderr).toContain('Migration ID must be provided')
    expect(stdout).toContain('my-migration')
    expect(stdout).toContain('My Migration')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('surfaces a clear error when listing migrations fails for a non-ENOENT reason', async () => {
    mockReaddir.mockRejectedValueOnce(new Error('Unexpected token in migration file'))

    const {error} = await testCommand(RunMigrationCommand, [], {
      mocks: {
        ...defaultMocks,
        cliConfig: {api: {}},
      },
    })

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('Unexpected token in migration file')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('shows error if more than one migration have the same name', async () => {
    mockReaddir.mockResolvedValue([
      {isDirectory: () => false, name: 'rename-tags.js'} as unknown as Awaited<
        ReturnType<typeof readdir>
      >[0],
      {isDirectory: () => false, name: 'rename-tags.js'} as unknown as Awaited<
        ReturnType<typeof readdir>
      >[0],
    ])

    mockResolveMigrationScript.mockResolvedValueOnce([
      {
        absolutePath: '/test/project/migrations/rename-tags.js',
        mod: {
          default: {
            migrate: vi.fn(),
            title: 'Rename tags to categories',
          } as Migration,
        },
        relativePath: 'migrations/rename-tags.js',
      },
      {
        absolutePath: '/test/project/migrations/rename-tags.js',
        mod: {
          default: {
            migrate: vi.fn(),
            title: 'Rename tags to categories',
          } as Migration,
        },
        relativePath: 'migrations/rename-tags.js',
      },
    ])

    const {error} = await testCommand(RunMigrationCommand, ['rename-tags'], {
      mocks: {
        ...defaultMocks,
        cliConfig: {
          api: {
            dataset: 'production',
            projectId: 'test-project',
          },
        },
      },
    })

    expect(error?.message).toContain('Found multiple migrations for "rename-tags"')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('shows error if there is no script attached to migration', async () => {
    mockResolveMigrationScript.mockResolvedValueOnce([])

    const {error} = await testCommand(RunMigrationCommand, ['my-migration'], {
      mocks: {
        ...defaultMocks,
        cliConfig: {
          api: {
            dataset: 'production',
            projectId: 'test-project',
          },
        },
      },
    })

    expect(error?.message).toContain('No migration found for "my-migration"')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('shows error if the migration script contains up in mod property', async () => {
    mockResolveMigrationScript.mockResolvedValueOnce([
      {
        absolutePath: '/test/project/migrations/my-migration.ts',
        mod: {
          default: {
            migrate: vi.fn(),
            title: 'My migration',
          } as Migration,
          up: vi.fn(),
        },
        relativePath: 'migrations/my-migration.ts',
      },
    ])

    const {error} = await testCommand(RunMigrationCommand, ['my-migration'], {
      mocks: {
        ...defaultMocks,
        cliConfig: {
          api: {
            dataset: 'production',
            projectId: 'test-project',
          },
        },
      },
    })

    expect(error?.message).toContain('Named "up"/"down" migration exports are not supported')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('shows error if the migration script contains down in mod property', async () => {
    mockResolveMigrationScript.mockResolvedValueOnce([
      {
        absolutePath: '/test/project/migrations/my-migration.ts',
        mod: {
          default: {
            migrate: vi.fn(),
            title: 'My migration',
          } as Migration,
          down: vi.fn(),
        },
        relativePath: 'migrations/my-migration.ts',
      },
    ])

    const {error} = await testCommand(RunMigrationCommand, ['my-migration'], {
      mocks: {
        ...defaultMocks,
        cliConfig: {
          api: {
            dataset: 'production',
            projectId: 'test-project',
          },
        },
      },
    })

    expect(error?.message).toContain('Named "up"/"down" migration exports are not supported')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('shows error if from-export and no-dry-run flags are passed', async () => {
    const {error} = await testCommand(
      RunMigrationCommand,
      ['my-migration', '--from-export', 'production.tar.gz', '--no-dry-run'],
      {
        mocks: {
          ...defaultMocks,
          cliConfig: {
            api: {
              dataset: 'production',
              projectId: 'test-project',
            },
          },
        },
      },
    )

    expect(error?.message).toContain('Can only dry run migrations from a dataset export file')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('shows error if concurrency flag is passed with value greater than the max concurrency value', async () => {
    const {error} = await testCommand(
      RunMigrationCommand,
      ['my-migration', '--concurrency', '11'],
      {
        mocks: {
          ...defaultMocks,
          cliConfig: {
            api: {
              dataset: 'production',
              projectId: 'test-project',
            },
          },
        },
      },
    )

    expect(error?.message).toContain('Concurrency exceeds the maximum allowed value of 10')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('shows error if concurrency flag is passed with 0', async () => {
    const {error} = await testCommand(RunMigrationCommand, ['my-migration', '--concurrency', '0'], {
      mocks: {
        ...defaultMocks,
        cliConfig: {
          api: {
            dataset: 'production',
            projectId: 'test-project',
          },
        },
      },
    })

    expect(error?.message).toContain('Concurrency must be a positive number, got 0')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('runs dry run migration by default', async () => {
    const {stdout} = await testCommand(RunMigrationCommand, ['my-migration'], {
      mocks: {
        ...defaultMocks,
        cliConfig: {
          api: {
            dataset: 'production',
            projectId: 'test-project',
          },
        },
      },
    })

    expect(stdout).toContain('Running migration "my-migration" in dry mode')
    expect(stdout).toContain('Project id:  test-project')
    expect(stdout).toContain('Dataset:     production')
    expect(stdout).toContain(`[patch] [article] RDP0avd8MWK480sF2ok0FJ`)
    expect(stdout).toContain(`creator ....................... setIfMissing(undefined)`)
    expect(stdout).toContain(`[patch] [article] RDP0avd8MWK480sF2ok0FJ`)
    expect(stdout).toContain(`author ........................ unset()`)

    // Verify the CLI handed @sanity/migrate the right info: full API config
    // (incl. token + apiVersion) and the resolved migration as the source.
    expect(mockDryRun).toHaveBeenCalledWith(
      expect.objectContaining({
        api: expect.objectContaining({
          apiHost: 'https://api.sanity.io',
          apiVersion: 'v2024-01-29',
          dataset: 'production',
          projectId: 'test-project',
          token: 'mock-token',
        }),
        exportPath: undefined,
      }),
      expect.objectContaining({documentTypes: ['article'], title: 'My Migration'}),
    )
  })

  test('reports when a dry run produces no mutations', async () => {
    mockDryRun.mockImplementationOnce(async function* () {})

    const {stdout} = await testCommand(RunMigrationCommand, ['my-migration'], {
      mocks: {
        ...defaultMocks,
        cliConfig: {api: {dataset: 'production', projectId: 'test-project'}},
      },
    })

    expect(stdout).toContain('No mutations were produced by this migration.')
    expect(stdout).not.toContain('must be an archive')
  })

  test('explains the archive requirement when a dry run from export produces no mutations', async () => {
    mockDryRun.mockImplementationOnce(async function* () {})

    const {stdout} = await testCommand(
      RunMigrationCommand,
      ['my-migration', '--from-export', 'production.ndjson'],
      {
        mocks: {
          ...defaultMocks,
          cliConfig: {api: {dataset: 'production', projectId: 'test-project'}},
        },
      },
    )

    expect(stdout).toContain('No mutations were produced by this migration.')
    expect(stdout).toContain(
      'The export must be an archive (.tar.gz) containing an .ndjson data file.',
    )
  })

  test('does not report an empty dry run when mutations were produced', async () => {
    const {stdout} = await testCommand(RunMigrationCommand, ['my-migration'], {
      mocks: {
        ...defaultMocks,
        cliConfig: {api: {dataset: 'production', projectId: 'test-project'}},
      },
    })

    expect(stdout).not.toContain('No mutations were produced')
  })

  test('runs dry run migration from export', async () => {
    const {stdout} = await testCommand(
      RunMigrationCommand,
      ['my-migration', '--from-export', 'production.tar.gz'],
      {
        mocks: {
          ...defaultMocks,
          cliConfig: {
            api: {
              dataset: 'production',
              projectId: 'test-project',
            },
          },
        },
      },
    )

    expect(stdout).toContain('Running migration "my-migration" in dry mode')
    expect(stdout).toContain('Using export production.tar.gz')

    // The local export path is forwarded to @sanity/migrate as the source.
    expect(mockDryRun).toHaveBeenCalledWith(
      expect.objectContaining({
        api: expect.objectContaining({projectId: 'test-project', token: 'mock-token'}),
        exportPath: 'production.tar.gz',
      }),
      expect.objectContaining({title: 'My Migration'}),
    )
  })

  test('errors when users passes no-dry-run flag and says no to confirm prompt', async () => {
    mockConfirm.mockResolvedValueOnce(false)

    const {error} = await testCommand(RunMigrationCommand, ['my-migration', '--no-dry-run'], {
      mocks: {
        ...defaultMocks,
        cliConfig: {
          api: {
            dataset: 'production',
            projectId: 'test-project',
          },
        },
      },
    })

    expect(mockConfirm).toHaveBeenCalledWith({
      message: expect.stringContaining('Are you sure?'),
    })
    // Verify the message contains the key info (may be wrapped in ANSI codes on some Node versions)
    const confirmMessage = mockConfirm.mock.calls[0]?.[0]?.message ?? ''
    expect(confirmMessage).toContain('production')
    expect(confirmMessage).toContain('test-project')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('successfully calls migration when user confirms yes', async () => {
    mockConfirm.mockResolvedValueOnce(true)

    mockRun.mockImplementation(async (config) => {
      if (config.onProgress) {
        config.onProgress({
          completedTransactions: [{id: 'tx-1', mutations: []}],
          currentTransactions: [],
          documents: 100,
          done: true,
          mutations: 50,
          pending: 0,
        })
      }
    })

    const {stdout} = await testCommand(RunMigrationCommand, ['my-migration', '--no-dry-run'], {
      mocks: {
        ...defaultMocks,
        cliConfig: {
          api: {
            dataset: 'production',
            projectId: 'test-project',
          },
        },
      },
    })

    expect(stdout).toContain('Note: During migrations, your webhooks stay active.')
    expect(stdout).toContain(
      'To adjust them, launch the management interface with sanity manage, navigate to the API settings, and toggle the webhooks before and after the migration as needed.',
    )
    expect(mocks.spinner).toHaveBeenCalledWith(
      expect.stringContaining('Running migration "my-migration"'),
    )
    // The spinner is finalized exactly once, when the migration reports done.
    expect(mockSpinner.stopAndPersist).toHaveBeenCalledTimes(1)
    expect(mockSpinner.text).toContain('Migration "my-migration" completed')
    expect(mockSpinner.text).toContain('Project id:  test-project')
    expect(mockSpinner.text).toContain('Dataset:     production')
    expect(mockSpinner.text).toContain('100 documents processed')
    expect(mockSpinner.text).toContain('50 mutations generated')
    expect(mockSpinner.text).toContain('1 transactions committed')

    // Verify the CLI invoked the real run() entrypoint with the full API config,
    // the validated concurrency, a progress callback, and the resolved migration.
    expect(mockRun).toHaveBeenCalledWith(
      expect.objectContaining({
        api: expect.objectContaining({
          apiHost: 'https://api.sanity.io',
          apiVersion: 'v2024-01-29',
          dataset: 'production',
          projectId: 'test-project',
          token: 'mock-token',
        }),
        concurrency: expect.any(Number),
        onProgress: expect.any(Function),
      }),
      expect.objectContaining({documentTypes: ['article'], title: 'My Migration'}),
    )
  })

  test('shows progress updates while migration is running', async () => {
    mockConfirm.mockResolvedValueOnce(true)

    mockRun.mockImplementation(async (config) => {
      if (config.onProgress) {
        config.onProgress({
          completedTransactions: [],
          currentTransactions: [{id: 'tx-1', mutations: [], type: 'transaction'}],
          documents: 50,
          done: false,
          mutations: 25,
          pending: 5,
        })
      }
    })

    await testCommand(RunMigrationCommand, ['my-migration', '--no-dry-run'], {
      mocks: {
        ...defaultMocks,
        cliConfig: {
          api: {
            dataset: 'production',
            projectId: 'test-project',
          },
        },
      },
    })

    // While the migration is still running it should update the spinner, not
    // finalize it (stopAndPersist) on every in-progress callback.
    expect(mockSpinner.stopAndPersist).not.toHaveBeenCalled()
    expect(mockSpinner.text).toContain('Running migration "my-migration"')
    expect(mockSpinner.text).toContain('Project id:')
    expect(mockSpinner.text).toContain('test-project')
    expect(mockSpinner.text).toContain('Dataset:')
    expect(mockSpinner.text).toContain('production')
    expect(mockSpinner.text).toContain('Document type:')
    expect(mockSpinner.text).toContain('article')
    expect(mockSpinner.text).toContain('50 documents processed…')
    expect(mockSpinner.text).toContain('25 mutations generated…')
    expect(mockSpinner.text).toContain('5 requests pending…')
    expect(mockSpinner.text).toContain('0 transactions committed.')
    expect(mockSpinner.text).toContain('» [transaction] tx-1')
  })

  test('stops the spinner when the migration run throws', async () => {
    mockConfirm.mockResolvedValueOnce(true)
    mockRun.mockRejectedValueOnce(new Error('migration failed'))

    const {error} = await testCommand(RunMigrationCommand, ['my-migration', '--no-dry-run'], {
      mocks: {
        ...defaultMocks,
        cliConfig: {
          api: {
            dataset: 'production',
            projectId: 'test-project',
          },
        },
      },
    })

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('migration failed')
    // The spinner must be stopped even when run() rejects, so it does not keep
    // animating after the command has failed.
    expect(mockSpinner.stop).toHaveBeenCalled()
  })

  test('persists the progress summary when the migration run throws partway', async () => {
    mockConfirm.mockResolvedValueOnce(true)
    mockRun.mockImplementation(async (config) => {
      config.onProgress?.({
        completedTransactions: [
          {id: 'tx-1', mutations: []},
          {id: 'tx-2', mutations: []},
        ],
        currentTransactions: [],
        documents: 42,
        done: false,
        mutations: 21,
        pending: 3,
      })
      throw new Error('migration failed')
    })

    const {error} = await testCommand(RunMigrationCommand, ['my-migration', '--no-dry-run'], {
      mocks: {
        ...defaultMocks,
        cliConfig: {api: {dataset: 'production', projectId: 'test-project'}},
      },
    })

    expect(error).toBeInstanceOf(Error)
    // `stop()` clears the spinner region, so the counters are only visible if the
    // failure path persists them first.
    expect(mockSpinner.stopAndPersist).toHaveBeenCalledTimes(1)
    expect(mockSpinner.text).toContain('Migration "my-migration" failed.')
    expect(mockSpinner.text).toContain('42 documents processed')
    expect(mockSpinner.text).toContain('21 mutations generated')
    expect(mockSpinner.text).toContain('2 transactions committed')
  })

  test('does not persist a progress summary on failure when --no-progress is passed', async () => {
    mockConfirm.mockResolvedValueOnce(true)
    mockRun.mockImplementation(async (config) => {
      config.onProgress?.({
        completedTransactions: [],
        currentTransactions: [],
        documents: 1,
        done: false,
        mutations: 1,
        pending: 0,
      })
      throw new Error('migration failed')
    })

    const {error} = await testCommand(
      RunMigrationCommand,
      ['my-migration', '--no-dry-run', '--no-progress'],
      {
        mocks: {
          ...defaultMocks,
          cliConfig: {api: {dataset: 'production', projectId: 'test-project'}},
        },
      },
    )

    expect(error).toBeInstanceOf(Error)
    expect(mockSpinner.stopAndPersist).not.toHaveBeenCalled()
  })

  test('prints unknown transaction outcome recovery details without oclif wrapping them', async () => {
    mockConfirm.mockResolvedValueOnce(true)

    const transactionId = '1ca5a8d8-15d7-4db4-84fa-02a25aaea5ef'
    const cause = Object.assign(new Error('Headers Timeout Error'), {
      code: 'UND_ERR_HEADERS_TIMEOUT',
      name: 'HeadersTimeoutError',
    })
    const unknownOutcome = new UnknownTransactionOutcomeError([transactionId], {
      api: {
        apiHost: 'https://api.sanity.io',
        apiVersion: 'v2024-01-29',
        dataset: 'production',
        projectId: 'test-project',
        token: 'mock-token',
      },
      cause: new Error('fetch failed', {cause}),
    })

    mockRun.mockRejectedValueOnce(unknownOutcome)

    const {error, stderr} = await testCommand(
      RunMigrationCommand,
      ['my-migration', '--no-dry-run'],
      {
        mocks: {
          ...defaultMocks,
          cliConfig: {api: {dataset: 'production', projectId: 'test-project'}},
        },
      },
    )

    // The transaction log URL is the most actionable line in the message, so it
    // has to reach stderr in one piece rather than through oclif's hard wrap.
    const transactionLogUrl = `https://test-project.api.sanity.io/v2024-01-29/data/history/production/transactions?excludeContent=true&fromTransaction=${transactionId}&limit=1`
    expect(stderr).toContain(transactionLogUrl)
    expect(stderr).toContain(transactionId)
    expect(stderr).toContain('https://www.sanity.io/docs/history-api')

    // The transport failure that caused the unknown outcome is still reported.
    expect(stderr).toContain('Caused by: Error: fetch failed')
    expect(stderr).toContain('Caused by: HeadersTimeoutError: Headers Timeout Error')
    expect(stderr).toContain('Code: UND_ERR_HEADERS_TIMEOUT')

    // The rethrown error only carries the exit code, and stays short enough that
    // oclif's wrapping cannot mangle anything that matters.
    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toBe(
      'Migration "my-migration" failed: the outcome of 1 transaction is unknown. See the transaction log details above.',
    )
    expect(error?.oclif?.exit).toBe(1)
  })

  test('lists every unknown transaction and pluralizes the summary', async () => {
    mockConfirm.mockResolvedValueOnce(true)

    const transactionIds = [
      '1ca5a8d8-15d7-4db4-84fa-02a25aaea5ef',
      '2db6b9e9-26e8-5ec5-95fb-13b36bbfb6f0',
    ]
    mockRun.mockRejectedValueOnce(
      new UnknownTransactionOutcomeError(transactionIds, {
        api: {
          apiVersion: 'v2024-01-29',
          dataset: 'production',
          projectId: 'test-project',
          token: 'mock-token',
        },
        // A non-Error cause must not break the cause chain formatting.
        cause: 'connection reset',
      }),
    )

    const {error, stderr} = await testCommand(
      RunMigrationCommand,
      ['my-migration', '--no-dry-run'],
      {
        mocks: {
          ...defaultMocks,
          cliConfig: {api: {dataset: 'production', projectId: 'test-project'}},
        },
      },
    )

    for (const transactionId of transactionIds) {
      expect(stderr).toContain(
        `https://test-project.api.sanity.io/v2024-01-29/data/history/production/transactions?excludeContent=true&fromTransaction=${transactionId}&limit=1`,
      )
    }

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toBe(
      'Migration "my-migration" failed: the outcomes of 2 transactions are unknown. See the transaction log details above.',
    )
    expect(error?.oclif?.exit).toBe(1)
  })
})
