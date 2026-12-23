import path from 'node:path'
import {styleText} from 'node:util'

import {Args, Flags} from '@oclif/core'
import {exitCodes, getProjectCliClient, SanityCommand, subdebug} from '@sanity/cli-core'
import {confirm, spinner} from '@sanity/cli-core/ux'
import {
  type APIConfig,
  DEFAULT_MUTATION_CONCURRENCY,
  dryRun,
  MAX_MUTATION_CONCURRENCY,
  type Migration,
  type MigrationProgress,
  run,
  UnknownTransactionOutcomeError,
} from '@sanity/migrate'

import {DEFAULT_API_VERSION, MIGRATIONS_DIRECTORY} from '../../actions/migration/constants.js'
import {ensureApiVersionFormat} from '../../actions/migration/ensureApiVersionFormat.js'
import {prettyFormat} from '../../actions/migration/prettyMutationFormatter.js'
import {resolveMigrations} from '../../actions/migration/resolveMigrations.js'
import {
  isLoadableMigrationScript,
  resolveMigrationScript,
} from '../../actions/migration/resolveMigrationScript.js'
import {resolveBlueprintMode} from '../../actions/targets/blueprintMode.js'
import {resolveCommandTarget} from '../../actions/targets/resolveCommandTarget.js'
import {readDatasetTarget, readProjectTarget} from '../../actions/targets/targetEnvironment.js'
import {Table} from '../../util/responsiveTable.js'
import {getBlueprintsFlag, getProjectIdFlag} from '../../util/sharedFlags.js'
import {defineCommandTelemetry} from '../../util/telemetry/commandTelemetry.js'

const runMigrationDebug = subdebug('migration:run')

/**
 * Renders the `cause` chain of an error the way oclif's own error printer would.
 *
 * Used when printing an error ourselves to bypass oclif's hard word wrapping:
 * the underlying transport error (a timeout, a dropped connection) is the part
 * that explains _why_ the outcome is unknown, so it should not be dropped just
 * because the top-level message is printed separately.
 */
function formatCauseChain(error: unknown): string[] {
  const lines: string[] = []
  let cause: unknown = error instanceof Error ? error.cause : undefined

  while (cause instanceof Error) {
    lines.push(`Caused by: ${cause.name}: ${cause.message}`)
    if ('code' in cause && typeof cause.code === 'string') {
      lines.push(`Code: ${cause.code}`)
    }
    cause = cause.cause
  }

  return lines
}

export type RunMigrationFlags = RunMigrationCommand['flags']

export class RunMigrationCommand extends SanityCommand<typeof RunMigrationCommand> {
  static override args = {
    id: Args.string({
      description: 'ID',
      required: false,
    }),
  }

  static override description = 'Run a migration against a dataset'

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %> <id>',
      description: 'dry run the migration',
    },
    {
      command:
        '<%= config.bin %> <%= command.id %> <id> --no-dry-run --project xyz --dataset staging',
      description: 'execute the migration against a dataset',
    },
    {
      command:
        '<%= config.bin %> <%= command.id %> <id> --from-export=production.tar.gz --no-dry-run --project xyz --dataset staging',
      description: 'execute the migration using a dataset export as the source',
    },
  ]

  static override flags = {
    ...getBlueprintsFlag(),
    'api-version': Flags.string({
      description: `API version to use when migrating. Defaults to ${DEFAULT_API_VERSION}.`,
    }),
    concurrency: Flags.integer({
      default: DEFAULT_MUTATION_CONCURRENCY,
      description: `How many mutation requests to run in parallel. Must be between 1 and ${MAX_MUTATION_CONCURRENCY}. Default: ${DEFAULT_MUTATION_CONCURRENCY}.`,
    }),
    confirm: Flags.boolean({
      allowNo: true,
      default: true,
      description:
        'Prompt for confirmation before running the migration (default: true). Use --no-confirm to skip.',
    }),
    dataset: Flags.string({
      description:
        'Dataset to migrate. Defaults to the dataset configured in your Sanity CLI config.',
    }),
    'dry-run': Flags.boolean({
      allowNo: true,
      default: true,
      description:
        'By default the migration runs in dry mode. Use --no-dry-run to migrate dataset.',
    }),
    'from-export': Flags.string({
      description:
        'Use a local dataset export archive (.tar.gz, as produced by `sanity dataset export`) as source for migration instead of calling the Sanity API. Plain .ndjson files are not supported. Note: this is only supported for dry runs.',
    }),
    progress: Flags.boolean({
      allowNo: true,
      default: true,
      description:
        'Display progress during migration (default: true). Use --no-progress to hide output.',
    }),
    ...getProjectIdFlag({
      description: 'Project ID of the dataset to migrate',
      semantics: 'override',
    }),
  }

  static override hiddenAliases = ['migration:run']

  static telemetry = defineCommandTelemetry(this.flags, {redact: ['from-export']})

  public async run(): Promise<void> {
    const {args, flags} = await this.parse(RunMigrationCommand)
    const {directory: workDir} = await this.getProjectRoot()
    const id = args.id
    const migrationsDirectoryPath = path.join(workDir, MIGRATIONS_DIRECTORY)

    // Listing migrations (no id given) only needs a project root, mirroring
    // `sanity migrations list` — it must not require api.projectId/dataset.
    if (!id) {
      this.warn(styleText('red', 'Error: Migration ID must be provided'))

      let migrations: Awaited<ReturnType<typeof resolveMigrations>> = []
      try {
        migrations = await resolveMigrations(workDir)
      } catch (error) {
        // A missing migrations folder is expected for a fresh project; surface
        // any other failure (e.g. a syntax error in a migration file).
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
          this.error(
            `Failed to list migrations: ${error instanceof Error ? error.message : String(error)}`,
            {exit: exitCodes.RUNTIME_ERROR},
          )
        }
      }

      if (migrations.length === 0) {
        this.log('\nNo migrations found in the project')
        this.log(
          `Run ${styleText('green', '`sanity migration create <NAME>`')} to create a new migration`,
        )
        this.exit(exitCodes.RUNTIME_ERROR)
      }

      const table = new Table({
        columns: [
          {alignment: 'left', name: 'id', title: 'ID'},
          {alignment: 'left', name: 'title', title: 'Title'},
        ],
        title: `Migrations found in project`,
      })

      for (const definedMigration of migrations) {
        table.addRow({id: definedMigration.id, title: definedMigration.migration.title})
      }
      this.log(table.render())
      this.log('\nRun `sanity migration run <ID>` to run a migration')

      this.exit(exitCodes.RUNTIME_ERROR)
    }

    const fromExport = flags['from-export']
    const dry = flags['dry-run']
    const dataset = readDatasetTarget(flags.dataset)
    const project = flags.project
    const directProject = readProjectTarget(project)
    const apiVersion = ensureApiVersionFormat(flags['api-version'] ?? DEFAULT_API_VERSION)

    if ((flags.dataset || project) && (!dataset || !directProject)) {
      this.error('If either --dataset or --project is provided, both must be provided', {
        exit: exitCodes.RUNTIME_ERROR,
      })
    }

    const mode = resolveBlueprintMode(flags.blueprints)
    const target =
      mode === 'blueprints'
        ? await resolveCommandTarget({
            dataset,
            mode,
            needsDataset: true,
            project,
            unattended: this.isUnattended(),
          })
        : await this.resolveClassicTarget({dataset, project: directProject})

    const candidates = await resolveMigrationScript(workDir, id)
    const resolvedScripts = candidates.filter((candidate) => isLoadableMigrationScript(candidate))

    if (resolvedScripts.length > 1) {
      // todo: consider prompt user about which one to run? note: it's likely a mistake if multiple files resolve to the same name
      this.error(
        `Found multiple migrations for "${id}" in ${styleText('cyan', migrationsDirectoryPath)}: \n - ${candidates
          .map((candidate) => path.relative(migrationsDirectoryPath, candidate.absolutePath))
          .join('\n - ')}`,
        {exit: exitCodes.RUNTIME_ERROR},
      )
    }

    const script = resolvedScripts[0]
    if (!script) {
      this.error(
        `No migration found for "${id}" in ${styleText('cyan', migrationsDirectoryPath)}. Make sure that the migration file exists and exports a valid migration as its default export.\n
 Tried the following files:\n - ${candidates
   .map((candidate) => path.relative(migrationsDirectoryPath, candidate.absolutePath))
   .join('\n - ')}`,
        {exit: exitCodes.RUNTIME_ERROR},
      )
    }

    const mod = script.mod
    if ('up' in mod || 'down' in mod) {
      // todo: consider adding support for up/down as separate named exports
      // For now, make sure we reserve the names for future use
      this.error(
        'Named "up"/"down" migration exports are not supported at this time, please export your migration as the default export',
        {
          exit: exitCodes.RUNTIME_ERROR,
        },
      )
    }

    const migration: Migration = mod.default

    if (fromExport && !dry) {
      this.error('Can only dry run migrations from a dataset export file', {
        exit: exitCodes.RUNTIME_ERROR,
      })
    }

    const concurrency = flags.concurrency
    if (concurrency !== undefined) {
      if (concurrency > MAX_MUTATION_CONCURRENCY) {
        this.error(`Concurrency exceeds the maximum allowed value of ${MAX_MUTATION_CONCURRENCY}`, {
          exit: exitCodes.RUNTIME_ERROR,
        })
      }

      if (concurrency < 1) {
        this.error(`Concurrency must be a positive number, got ${concurrency}`, {
          exit: exitCodes.RUNTIME_ERROR,
        })
      }
    }

    const projectClient = await getProjectCliClient({
      apiVersion,
      projectId: target.projectId,
      requireUser: true,
    })
    const projectConfig = projectClient.config()

    const apiConfig: APIConfig = {
      apiHost: projectConfig.apiHost,
      apiVersion,
      dataset: target.dataset,
      projectId: target.projectId,
      token: projectConfig.token!,
    } as const
    if (dry) {
      await this.dryRunHandler(id, migration, apiConfig, fromExport)
      return
    }

    this.log(
      `\n${styleText(['yellow', 'bold'], 'Note: During migrations, your webhooks stay active.')}`,
    )
    this.log(
      `To adjust them, launch the management interface with ${styleText('cyan', 'sanity manage')}, navigate to the API settings, and toggle the webhooks before and after the migration as needed.\n`,
    )

    if (flags.confirm) {
      await this.promptConfirmMigrate(apiConfig)
    }

    const spin = spinner(`Running migration "${id}"`).start()
    const onProgress = this.createProgress(spin, flags, id, dry, apiConfig, migration)
    let lastProgress: MigrationProgress | undefined

    try {
      await run(
        {
          api: apiConfig,
          concurrency,
          onProgress: (progress) => {
            lastProgress = progress
            onProgress(progress)
          },
        },
        migration,
      )
    } catch (err) {
      // ora's `stop()` clears the spinner region, taking the multi-line progress
      // block with it. Persist a failure summary first, so the transaction counts
      // (the only record of what was committed before the failure) survive.
      this.persistFailureSummary(spin, flags, id, apiConfig, lastProgress)

      if (err instanceof UnknownTransactionOutcomeError) {
        // oclif hard-wraps error messages, which splits the transaction log URLs
        // across lines and makes them impossible to copy. Print the recovery
        // instructions ourselves and rethrow something short for the exit code.
        this.logToStderr(err.message)
        for (const line of formatCauseChain(err)) {
          this.logToStderr(line)
        }

        const count = err.transactionIds.length
        this.error(
          `Migration "${id}" failed: the ${count === 1 ? 'outcome' : 'outcomes'} of ${count} ${
            count === 1 ? 'transaction' : 'transactions'
          } ${count === 1 ? 'is' : 'are'} unknown. See the transaction log details above.`,
          {exit: exitCodes.RUNTIME_ERROR},
        )
      }

      throw err
    } finally {
      spin.stop()
    }
  }

  private createProgress(
    progressSpinner: ReturnType<typeof spinner>,
    flags: RunMigrationFlags,
    id: string,
    dry: boolean,
    apiConfig: APIConfig,
    migration: Migration,
  ) {
    return function onProgress(progress: MigrationProgress) {
      if (!flags.progress) {
        progressSpinner.stop()
        return
      }
      if (progress.done) {
        progressSpinner.text = `Migration "${id}" completed.

  Project id:  ${styleText('bold', apiConfig.projectId)}
  Dataset:     ${styleText('bold', apiConfig.dataset)}

  ${progress.documents} documents processed.
  ${progress.mutations} mutations generated.
  ${styleText('green', String(progress.completedTransactions.length))} transactions committed.`
        progressSpinner.stopAndPersist({symbol: styleText('green', '✔')})
        return
      }

      for (const transaction of [null, ...progress.currentTransactions]) {
        progressSpinner.text = `Running migration "${id}" ${dry ? 'in dry mode...' : '...'}

  Project id:     ${styleText('bold', apiConfig.projectId)}
  Dataset:        ${styleText('bold', apiConfig.dataset)}
  Document type:  ${styleText('bold', migration.documentTypes?.join(',') ?? '')}

  ${progress.documents} documents processed…
  ${progress.mutations} mutations generated…
  ${styleText('blue', String(progress.pending))} requests pending…
  ${styleText('green', String(progress.completedTransactions.length))} transactions committed.

  ${
    transaction && !progress.done
      ? `» ${prettyFormat({indentSize: 2, migration, subject: transaction})}`
      : ''
  }`
      }
    }
  }

  private async dryRunHandler(
    id: string,
    migration: Migration,
    apiConfig: APIConfig,
    fromExport: string | undefined,
  ) {
    this.log(`Running migration "${id}" in dry mode`)

    if (fromExport) {
      this.log(`Using export ${styleText('cyan', fromExport)}`)
    }

    this.log()
    this.log(`Project id:  ${styleText('bold', apiConfig.projectId)}`)
    this.log(`Dataset:     ${styleText('bold', apiConfig.dataset)}`)

    let mutationCount = 0
    for await (const mutation of dryRun({api: apiConfig, exportPath: fromExport}, migration)) {
      if (!mutation) continue
      mutationCount++
      this.log()
      this.log(
        prettyFormat({
          migration,
          subject: mutation,
        }),
      )
    }

    if (mutationCount === 0) {
      this.log()
      this.log('No mutations were produced by this migration.')
      if (fromExport) {
        this.log('The export must be an archive (.tar.gz) containing an .ndjson data file.')
      }
    }
  }

  /**
   * Persist the last reported progress with a failure marker.
   *
   * Only the `progress.done` path finalizes the spinner on its own, so without
   * this the entire progress block is wiped when the migration fails partway.
   */
  private persistFailureSummary(
    progressSpinner: ReturnType<typeof spinner>,
    flags: RunMigrationFlags,
    id: string,
    apiConfig: APIConfig,
    progress: MigrationProgress | undefined,
  ) {
    // With `--no-progress` the spinner was already stopped and nothing was ever
    // rendered; a `done` progress event has already persisted its own summary.
    if (!flags.progress || !progress || progress.done) return

    progressSpinner.text = `Migration "${id}" failed.

  Project id:  ${styleText('bold', apiConfig.projectId)}
  Dataset:     ${styleText('bold', apiConfig.dataset)}

  ${progress.documents} documents processed.
  ${progress.mutations} mutations generated.
  ${styleText('green', String(progress.completedTransactions.length))} transactions committed.`
    progressSpinner.stopAndPersist({symbol: styleText('red', '✖')})
  }

  private async promptConfirmMigrate(apiConfig: APIConfig) {
    const response = await confirm({
      message: `This migration will run on the ${styleText(
        ['yellow', 'bold'],
        apiConfig.dataset,
      )} dataset in ${styleText(['yellow', 'bold'], apiConfig.projectId)} project. Are you sure?`,
    })

    if (!response) {
      runMigrationDebug('User aborted migration')
      this.exit(exitCodes.RUNTIME_ERROR)
    }
  }

  private async resolveClassicTarget({
    dataset,
    project,
  }: {
    dataset?: string
    project?: string
  }): Promise<{dataset: string; projectId: string}> {
    if (dataset && project) return {dataset, projectId: project}

    const cliConfig = await this.getCliConfig()
    const projectId = project ?? (await this.getProjectId())
    const targetDataset = dataset ?? cliConfig.api?.dataset

    if (!projectId) {
      this.error(
        'sanity.cli.js does not contain a project identifier ("api.projectId") and no --project option was provided.',
        {exit: exitCodes.RUNTIME_ERROR},
      )
    }

    if (!targetDataset) {
      this.error(
        'sanity.cli.js does not contain a dataset identifier ("api.dataset") and no --dataset option was provided.',
        {exit: exitCodes.RUNTIME_ERROR},
      )
    }

    return {dataset: targetDataset, projectId}
  }
}
