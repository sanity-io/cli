import {Args, Flags} from '@oclif/core'
import {CLIError} from '@oclif/core/errors'
import {exitCodes, SanityCommand, subdebug} from '@sanity/cli-core'
import {requiredWhenUnattended} from '@sanity/cli-core/flags'
import {input} from '@sanity/cli-core/ux'

import {processAliasName} from '../../../actions/dataset/processAliasName.js'
import {validateDatasetAliasName} from '../../../actions/dataset/validateDatasetAliasName.js'
import {resolveBlueprintMode} from '../../../actions/targets/blueprintMode.js'
import {resolveProjectForCommand} from '../../../actions/targets/resolveProjectForCommand.js'
import {listAliases, removeAlias} from '../../../services/datasetAliases.js'
import {getBlueprintsFlag, getProjectIdFlag} from '../../../util/sharedFlags.js'

const deleteAliasDebug = subdebug('dataset:alias:delete')

export class DeleteAliasCommand extends SanityCommand<typeof DeleteAliasCommand> {
  static override args = {
    aliasName: Args.string({
      description: 'Dataset alias name to delete',
      required: true,
    }),
  }

  static override description = 'Delete a dataset alias from the project'

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %> conference',
      description: 'Delete alias named "conference" with confirmation prompt',
    },
    {
      command: '<%= config.bin %> <%= command.id %> conference --force',
      description: 'Delete alias named "conference" without confirmation prompt',
    },
  ]

  static override flags = {
    ...getBlueprintsFlag(),
    ...getProjectIdFlag({
      description: 'Project ID to delete dataset alias from',
      semantics: 'override',
    }),
    force: requiredWhenUnattended(
      Flags.boolean({
        description: 'Skip confirmation prompt and delete immediately',
      }),
    ),
  }

  static override hiddenAliases: string[] = ['dataset:alias:delete']

  public async run(): Promise<void> {
    const {args, flags} = await this.parse(DeleteAliasCommand)
    const {force} = flags

    const {apiName, displayName} = processAliasName(args.aliasName)

    const nameError = validateDatasetAliasName(apiName)
    if (nameError) {
      this.error(nameError, {exit: exitCodes.USAGE_ERROR})
    }

    const projectId = await resolveProjectForCommand(
      this,
      flags,
      [
        {grant: 'read', permission: 'sanity.project.datasets'},
        {grant: 'delete', permission: 'sanity.project.datasets'},
      ],
      resolveBlueprintMode(flags.blueprints),
    )

    try {
      const aliases = await listAliases(projectId)
      const existingAlias = aliases.find((alias) => alias.name === apiName)

      if (!existingAlias) {
        this.error(`Dataset alias "${displayName}" does not exist`, {
          exit: exitCodes.RUNTIME_ERROR,
        })
      }

      if (force) {
        this.warn(`'--force' used: skipping confirmation, deleting alias "${displayName}"`)
      } else {
        await this.confirmDeletion(apiName, existingAlias.datasetName)
      }

      await removeAlias(projectId, apiName)

      this.log('Dataset alias deleted successfully')
    } catch (error) {
      if (error instanceof CLIError) throw error
      const errorMessage = error instanceof Error ? error.message : String(error)

      deleteAliasDebug(`Error deleting dataset alias ${args.aliasName}`, error)
      this.error(`Dataset alias deletion failed: ${errorMessage}`, {exit: exitCodes.RUNTIME_ERROR})
    }
  }

  private async confirmDeletion(aliasName: string, linkedDataset?: string | null): Promise<void> {
    const message = linkedDataset
      ? `This dataset alias is linked to ${linkedDataset}. Are you ABSOLUTELY sure you want to delete this dataset alias?\n  Type the name of the dataset alias to confirm delete:`
      : `Are you ABSOLUTELY sure you want to delete this dataset alias?\n  Type the name of the dataset alias to confirm delete:`

    await input({
      message,
      validate: (input) => {
        const trimmed = input.trim().replace(/^~/, '')
        return trimmed === aliasName || 'Incorrect dataset alias name. Ctrl + C to cancel delete.'
      },
    })
  }
}
