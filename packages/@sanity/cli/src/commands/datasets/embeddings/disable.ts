import {styleText} from 'node:util'

import {Args} from '@oclif/core'
import {CLIError} from '@oclif/core/errors'
import {exitCodes, SanityCommand, subdebug} from '@sanity/cli-core'

import {resolveDataset} from '../../../actions/dataset/resolveDataset.js'
import {
  assertDirectResourceWriteAllowed,
  resolveBlueprintMode,
} from '../../../actions/targets/blueprintMode.js'
import {readDatasetTarget, readProjectTarget} from '../../../actions/targets/targetEnvironment.js'
import {promptForProject} from '../../../prompts/promptForProject.js'
import {setEmbeddingsSettings} from '../../../services/embeddings.js'
import {getBlueprintsFlag, getProjectIdFlag} from '../../../util/sharedFlags.js'

const debug = subdebug('dataset:embeddings:disable')

export class DatasetEmbeddingsDisableCommand extends SanityCommand<
  typeof DatasetEmbeddingsDisableCommand
> {
  static override args = {
    dataset: Args.string({
      description: 'Dataset name to disable embeddings for',
      required: false,
    }),
  }

  static override description = 'Disable embeddings for a dataset'

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %> production',
      description: 'Disable embeddings for the production dataset',
    },
  ]

  static override flags = {
    ...getBlueprintsFlag(),
    ...getProjectIdFlag({
      description: 'Project ID to disable embeddings for',
      semantics: 'override',
    }),
  }

  static override hiddenAliases: string[] = ['dataset:embeddings:disable']

  public async run(): Promise<void> {
    const {args, flags} = await this.parse(DatasetEmbeddingsDisableCommand)
    assertDirectResourceWriteAllowed(resolveBlueprintMode(flags.blueprints))
    let dataset = readDatasetTarget(args.dataset)

    const projectId =
      readProjectTarget(flags.project) ??
      (await this.getProjectId({
        fallback: () =>
          promptForProject({
            requiredPermissions: [
              {grant: 'read', permission: 'sanity.project.datasets'},
              {grant: 'update', permission: 'sanity.project.datasets'},
            ],
          }),
      }))

    try {
      ;({dataset} = await resolveDataset({
        dataset,
        isUnattended: this.isUnattended(),
        output: this.output,
        projectId,
      }))
    } catch (error) {
      if (error instanceof CLIError) throw error
      const message = error instanceof Error ? error.message : String(error)
      debug(`Failed to resolve dataset: ${message}`, error)
      this.error(message, {exit: exitCodes.RUNTIME_ERROR})
    }

    try {
      await setEmbeddingsSettings({dataset, enabled: false, projectId})
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      debug(`Failed to disable embeddings: ${message}`, error)
      this.error(`Failed to disable embeddings: ${message}`, {exit: exitCodes.RUNTIME_ERROR})
    }

    this.log(styleText('green', `Disabled embeddings for dataset ${dataset}.`))
    this.log(styleText('yellow', 'Note: Existing embedding data will be removed.'))
  }
}
