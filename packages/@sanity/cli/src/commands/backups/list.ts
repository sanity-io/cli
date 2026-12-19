import {Args, Flags} from '@oclif/core'
import {exitCodes, SanityCommand, subdebug} from '@sanity/cli-core'
import {formatDateTime, parseDateOnly} from '@sanity/cli-core/dates'
import {select} from '@sanity/cli-core/ux'
import {type DatasetsResponse} from '@sanity/client'

import {assertDatasetExists} from '../../actions/backup/assertDatasetExist.js'
import {resolveBlueprintMode} from '../../actions/targets/blueprintMode.js'
import {resolveCommandTarget} from '../../actions/targets/resolveCommandTarget.js'
import {readDatasetTarget, readProjectTarget} from '../../actions/targets/targetEnvironment.js'
import {promptForProject} from '../../prompts/promptForProject.js'
import {listBackups} from '../../services/backup.js'
import {listDatasets} from '../../services/datasets.js'
import {type RequiredPermission} from '../../types/grants.js'
import {Table} from '../../util/responsiveTable.js'
import {getBlueprintsFlag, getProjectIdFlag} from '../../util/sharedFlags.js'

const listBackupDebug = subdebug('backup:list')

const DEFAULT_LIST_BACKUP_LIMIT = 30

type ListBackupRequestQueryParams = {
  after?: string
  before?: string
  limit: string
}

export class ListBackupCommand extends SanityCommand<typeof ListBackupCommand> {
  static override args = {
    dataset: Args.string({
      description: 'Dataset name to list backups for',
      required: false,
    }),
  }

  static override description = 'List available backups for a dataset'

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %>',
      description: 'List backups for a dataset interactively',
    },
    {
      command: '<%= config.bin %> <%= command.id %> production',
      description: 'List backups for the production dataset',
    },
    {
      command: '<%= config.bin %> <%= command.id %> production --limit 50',
      description: 'List up to 50 backups for the production dataset',
    },
    {
      command: '<%= config.bin %> <%= command.id %> production --after 2024-01-31 --limit 10',
      description: 'List up to 10 backups created after 2024-01-31',
    },
  ]

  static override flags = {
    ...getBlueprintsFlag(),
    ...getProjectIdFlag({
      description: 'Project ID to list backups for',
      semantics: 'override',
    }),
    after: Flags.string({
      description: 'Only return backups after this date (inclusive, YYYY-MM-DD format)',
    }),
    before: Flags.string({
      description: 'Only return backups before this date (exclusive, YYYY-MM-DD format)',
    }),
    limit: Flags.integer({
      char: 'l',
      default: DEFAULT_LIST_BACKUP_LIMIT,
      description: 'Maximum number of backups returned',
    }),
  }

  static override hiddenAliases: string[] = ['backup:list']

  public async run(): Promise<void> {
    const {args, flags} = await this.parse(ListBackupCommand)
    const mode = resolveBlueprintMode(flags.blueprints)
    const requiredPermissions: RequiredPermission[] = [
      {grant: 'read', permission: 'sanity.project.datasets'},
    ]
    const blueprintTarget =
      mode === 'blueprints'
        ? await resolveCommandTarget({
            dataset: args.dataset,
            datasetRetryInput: '<dataset>',
            mode,
            needsDataset: true,
            project: flags.project,
            requiredProjectPermissions: requiredPermissions,
            unattended: this.isUnattended(),
          })
        : undefined
    let dataset = blueprintTarget?.dataset ?? readDatasetTarget(args.dataset)

    const projectId =
      blueprintTarget?.projectId ??
      readProjectTarget(flags.project) ??
      (await this.getProjectId({fallback: () => promptForProject({requiredPermissions})}))

    let datasets: DatasetsResponse

    try {
      datasets = await listDatasets(projectId)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      listBackupDebug(`Failed to list datasets: ${message}`, error)
      this.error(`Failed to list datasets: ${message}`, {exit: exitCodes.RUNTIME_ERROR})
    }

    if (datasets.length === 0) {
      this.error('No datasets found in this project.', {exit: exitCodes.RUNTIME_ERROR})
    }

    if (dataset) {
      assertDatasetExists(datasets, dataset, this.output)
    } else if (this.isUnattended()) {
      this.error('Dataset is required in unattended mode. Pass it as the `<dataset>` argument.', {
        exit: exitCodes.USAGE_ERROR,
      })
    } else {
      dataset = await this.promptForDataset(datasets)
    }

    // Validate date flags
    if (flags.before || flags.after) {
      try {
        const parsedBefore = this.processDateFlag(flags.before, 'before')
        const parsedAfter = this.processDateFlag(flags.after, 'after')

        if (parsedAfter && parsedBefore && parsedAfter.getTime() > parsedBefore.getTime()) {
          this.error('--after date must be before --before', {exit: exitCodes.RUNTIME_ERROR})
        }
      } catch (err) {
        this.error(`Parsing date flags: ${err instanceof Error ? err.message : err}`, {
          exit: exitCodes.RUNTIME_ERROR,
        })
      }
    }

    // Validate limit flag
    if (flags.limit < 1 || flags.limit > Number.MAX_SAFE_INTEGER) {
      this.error(`Parsing --limit: must be an integer between 1 and ${Number.MAX_SAFE_INTEGER}`, {
        exit: exitCodes.RUNTIME_ERROR,
      })
    }

    const query: ListBackupRequestQueryParams = {
      limit: flags.limit.toString(),
    }

    if (flags.after) {
      query.after = flags.after
    }

    if (flags.before) {
      query.before = flags.before
    }

    try {
      const response = await listBackups({
        after: flags.after,
        before: flags.before,
        datasetName: dataset,
        limit: flags.limit,
        projectId,
      })

      if (response.backups.length === 0) {
        this.log('No backups found.')
        return
      }

      const table = new Table({
        columns: [
          {alignment: 'left', name: 'resource', title: 'RESOURCE'},
          {alignment: 'left', name: 'createdAt', title: 'CREATED AT'},
          {alignment: 'left', name: 'backupId', title: 'BACKUP ID'},
        ],
      })

      for (const backup of response.backups) {
        const {createdAt, id} = backup
        table.addRow({
          backupId: id,
          createdAt: formatDateTime(createdAt),
          resource: 'Dataset',
        })
      }

      this.log(table.render())

      listBackupDebug(
        `Successfully listed ${response.backups.length} backups for dataset ${dataset}`,
      )
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      listBackupDebug(`Failed to list backups for dataset ${dataset}:`, error)
      this.error(`List dataset backup failed: ${message}`, {exit: exitCodes.RUNTIME_ERROR})
    }
  }

  private processDateFlag(date: string | undefined, flagName: string): Date | undefined {
    if (!date) return undefined
    const parsedDate = parseDateOnly(date)
    if (parsedDate) {
      return parsedDate
    }

    throw new Error(`Invalid date format for '--${flagName}' flag. Use YYYY-MM-DD`)
  }

  private async promptForDataset(datasets: DatasetsResponse): Promise<string> {
    try {
      const choices = datasets.map((dataset) => ({
        name: dataset.name,
        value: dataset.name,
      }))

      return select({
        choices,
        message: 'Select the dataset name:',
      })
    } catch (error) {
      listBackupDebug(`Error selecting dataset`, error)
      this.error(`Failed to select dataset:\n${error instanceof Error ? error.message : error}`, {
        exit: exitCodes.RUNTIME_ERROR,
      })
    }
  }
}
