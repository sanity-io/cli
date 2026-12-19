import {styleText} from 'node:util'

import {Args} from '@oclif/core'
import {exitCodes, SanityCommand, subdebug} from '@sanity/cli-core'
import {select} from '@sanity/cli-core/ux'
import {type DatasetsResponse} from '@sanity/client'

import {assertDatasetExists} from '../../actions/backup/assertDatasetExist.js'
import {resolveBlueprintMode} from '../../actions/targets/blueprintMode.js'
import {resolveCommandTarget} from '../../actions/targets/resolveCommandTarget.js'
import {readDatasetTarget, readProjectTarget} from '../../actions/targets/targetEnvironment.js'
import {promptForProject} from '../../prompts/promptForProject.js'
import {setBackup} from '../../services/backup.js'
import {listDatasets} from '../../services/datasets.js'
import {type RequiredPermission} from '../../types/grants.js'
import {getBlueprintsFlag, getProjectIdFlag} from '../../util/sharedFlags.js'

const disableBackupDebug = subdebug('backup:disable')

export class DisableBackupCommand extends SanityCommand<typeof DisableBackupCommand> {
  static override args = {
    dataset: Args.string({
      description: 'Dataset name to disable backup for',
      required: false,
    }),
  }

  static override description = 'Disable backup for a dataset'

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %>',
      description: 'Interactively disable backup for a dataset',
    },
    {
      command: '<%= config.bin %> <%= command.id %> production',
      description: 'Disable backup for the production dataset',
    },
  ]

  static override flags = {
    ...getBlueprintsFlag(),
    ...getProjectIdFlag({
      description: 'Project ID to disable backups for',
      semantics: 'override',
    }),
  }

  static override hiddenAliases: string[] = ['backup:disable']

  public async run(): Promise<void> {
    const {args, flags} = await this.parse(DisableBackupCommand)
    const mode = resolveBlueprintMode(flags.blueprints)
    const requiredPermissions: RequiredPermission[] = [
      {grant: 'read', permission: 'sanity.project.datasets'},
      {grant: 'update', permission: 'sanity.project.datasets'},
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
      disableBackupDebug(`Failed to list datasets: ${message}`, error)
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

    try {
      await setBackup({dataset, projectId, status: false})

      this.log(`${styleText('green', `Disabled daily backups for dataset ${dataset}.\n`)}`)
      this.log(
        `${styleText('yellow', 'Note: Existing backups will be retained according to your retention policy.\n')}`,
      )

      disableBackupDebug(`Successfully disabled backup for dataset ${dataset}`)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      disableBackupDebug(`Failed to disable backup for dataset`, error)
      this.error(`Disabling dataset backup failed: ${message}`, {exit: exitCodes.RUNTIME_ERROR})
    }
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
      const err = error as Error
      disableBackupDebug(`Error fetching datasets`, err)
      this.error(`Failed to fetch datasets:\n${err.message}`, {exit: exitCodes.RUNTIME_ERROR})
    }
  }
}
