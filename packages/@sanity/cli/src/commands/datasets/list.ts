import {exitCodes, SanityCommand, subdebug} from '@sanity/cli-core'

import {resolveBlueprintMode} from '../../actions/targets/blueprintMode.js'
import {resolveProjectForCommand} from '../../actions/targets/resolveProjectForCommand.js'
import {listDatasetAliases, listDatasets} from '../../services/datasets.js'
import {getBlueprintsFlag, getProjectIdFlag} from '../../util/sharedFlags.js'

const listDatasetDebug = subdebug('dataset:list')

export class ListDatasetCommand extends SanityCommand<typeof ListDatasetCommand> {
  static override description = 'List datasets for the project'

  static override enableJsonFlag = true

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %>',
      description: 'List datasets for the project',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --json',
      description: 'List datasets and aliases in JSON format',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --project abc123',
      description: 'List datasets for a specific project',
    },
  ]

  static override flags = {
    ...getBlueprintsFlag(),
    ...getProjectIdFlag({
      description: 'Project ID to list datasets for',
      semantics: 'override',
    }),
  }

  static override hiddenAliases: string[] = ['dataset:list']

  public async run(): Promise<void> {
    const projectId = await resolveProjectForCommand(
      this,
      this.flags,
      [{grant: 'read', permission: 'sanity.project.datasets'}],
      resolveBlueprintMode(this.flags.blueprints),
    )

    const [datasets, aliases] = await Promise.allSettled([
      listDatasets(projectId),
      listDatasetAliases(projectId),
    ])

    if (datasets.status === 'rejected') {
      const err = datasets.reason as Error
      listDatasetDebug(`Error listing datasets for project ${projectId}`, err)
      this.error(`Dataset list retrieval failed: ${err.message}`, {exit: exitCodes.RUNTIME_ERROR})
    }

    const datasetList = datasets.value
    if (aliases.status === 'rejected') {
      listDatasetDebug(`Warning: Could not fetch aliases for project ${projectId}`, aliases.reason)
      if (this.flags.json) {
        const message =
          aliases.reason instanceof Error ? aliases.reason.message : String(aliases.reason)
        this.logDiagnostic(`Warning: Could not fetch dataset aliases: ${message}`)
      }
    }

    if (this.flags.json) {
      this.logJson({
        aliases: aliases.status === 'fulfilled' ? aliases.value : [],
        datasets: datasetList,
      })
      return
    }

    if (datasetList.length === 0) {
      this.log('No datasets found for this project.')
    } else {
      for (const dataset of datasetList) {
        this.log(dataset.name)
      }
    }

    if (aliases.status === 'fulfilled' && aliases.value.length > 0) {
      for (const alias of aliases.value) {
        const targetDataset = alias.datasetName || '<unlinked>'
        this.log(`~${alias.name} -> ${targetDataset}`)
      }
    }
  }
}
