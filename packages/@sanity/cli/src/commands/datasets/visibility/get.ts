import {Args} from '@oclif/core'
import {exitCodes, SanityCommand, subdebug} from '@sanity/cli-core'

import {validateDatasetName} from '../../../actions/dataset/validateDatasetName.js'
import {resolveBlueprintMode} from '../../../actions/targets/blueprintMode.js'
import {resolveProjectForCommand} from '../../../actions/targets/resolveProjectForCommand.js'
import {listDatasets} from '../../../services/datasets.js'
import {getBlueprintsFlag, getProjectIdFlag} from '../../../util/sharedFlags.js'

const getDebug = subdebug('dataset:visibility:get')

export class DatasetVisibilityGetCommand extends SanityCommand<typeof DatasetVisibilityGetCommand> {
  static override args = {
    dataset: Args.string({
      description: 'The name of the dataset to get visibility for',
      required: true,
    }),
  }

  static override description = 'Get the visibility of a dataset'

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %> my-dataset',
      description: 'Check the visibility of a dataset',
    },
  ]

  static override flags = {
    ...getBlueprintsFlag(),
    ...getProjectIdFlag({
      description: 'Project ID to get dataset visibility for',
      semantics: 'override',
    }),
  }

  static override hiddenAliases: string[] = ['dataset:visibility:get']

  public async run(): Promise<void> {
    const {args, flags} = await this.parse(DatasetVisibilityGetCommand)
    const {dataset} = args

    const projectId = await resolveProjectForCommand(
      this,
      flags,
      [{grant: 'read', permission: 'sanity.project.datasets'}],
      resolveBlueprintMode(flags.blueprints),
    )

    const dsError = validateDatasetName(dataset)
    if (dsError) {
      this.error(dsError, {exit: exitCodes.USAGE_ERROR})
    }

    let current
    try {
      const datasets = await listDatasets(projectId)
      current = datasets.find((curr: {name: string}) => curr.name === dataset)
    } catch (error) {
      getDebug(`Error listing datasets`, error)
      this.error(
        `Failed to list datasets: ${error instanceof Error ? error.message : String(error)}`,
        {exit: exitCodes.RUNTIME_ERROR},
      )
    }

    if (!current) {
      this.error(`Dataset not found: ${dataset}`, {exit: exitCodes.RUNTIME_ERROR})
    }

    this.log(current.aclMode)
  }
}
