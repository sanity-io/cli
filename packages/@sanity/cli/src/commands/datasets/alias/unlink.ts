import {Args, Flags} from '@oclif/core'
import {CLIError} from '@oclif/core/errors'
import {exitCodes, SanityCommand, subdebug} from '@sanity/cli-core'
import {requiredWhenUnattended} from '@sanity/cli-core/flags'
import {input} from '@sanity/cli-core/ux'

import {processAliasName} from '../../../actions/dataset/processAliasName.js'
import {validateDatasetAliasName} from '../../../actions/dataset/validateDatasetAliasName.js'
import {resolveBlueprintMode} from '../../../actions/targets/blueprintMode.js'
import {resolveProjectForCommand} from '../../../actions/targets/resolveProjectForCommand.js'
import {promptForDatasetAliasName} from '../../../prompts/promptForDatasetAliasName.js'
import {listAliases, unlinkAlias} from '../../../services/datasetAliases.js'
import {getBlueprintsFlag, getProjectIdFlag} from '../../../util/sharedFlags.js'

const unlinkAliasDebug = subdebug('dataset:alias:unlink')

export class UnlinkAliasCommand extends SanityCommand<typeof UnlinkAliasCommand> {
  static override args = {
    aliasName: Args.string({
      description: 'Dataset alias name to unlink',
      required: false,
    }),
  }

  static override description = 'Unlink a dataset alias from its dataset in the project'

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %>',
      description: 'Unlink an alias with interactive selection',
    },
    {
      command: '<%= config.bin %> <%= command.id %> conference',
      description: 'Unlink alias "conference" with confirmation prompt',
    },
    {
      command: '<%= config.bin %> <%= command.id %> conference --force',
      description: 'Unlink alias "conference" without confirmation prompt',
    },
  ]

  static override flags = {
    ...getBlueprintsFlag(),
    ...getProjectIdFlag({
      description: 'Project ID to unlink dataset alias in',
      semantics: 'override',
    }),
    force: requiredWhenUnattended(
      Flags.boolean({
        description: 'Skip confirmation prompt and unlink immediately',
      }),
    ),
  }

  static override hiddenAliases: string[] = ['dataset:alias:unlink']

  public async run(): Promise<void> {
    const {args, flags} = await this.parse(UnlinkAliasCommand)
    const {force} = flags

    if (!args.aliasName && this.isUnattended()) {
      this.error('Dataset alias name is required. Pass it as the `<aliasName>` argument.', {
        exit: exitCodes.USAGE_ERROR,
      })
    }

    if (args.aliasName) {
      const {apiName} = processAliasName(args.aliasName)
      const nameError = validateDatasetAliasName(apiName)
      if (nameError) {
        this.error(nameError, {exit: exitCodes.USAGE_ERROR})
      }
    }

    const projectId = await resolveProjectForCommand(
      this,
      flags,
      [
        {grant: 'read', permission: 'sanity.project.datasets'},
        {grant: 'update', permission: 'sanity.project.datasets'},
      ],
      resolveBlueprintMode(flags.blueprints),
    )

    try {
      const aliasNameInput = args.aliasName || (await promptForDatasetAliasName())
      const {apiName, displayName} = processAliasName(aliasNameInput)

      const nameError = validateDatasetAliasName(apiName)
      if (nameError) {
        this.error(nameError, {exit: exitCodes.USAGE_ERROR})
      }

      const aliases = await listAliases(projectId)

      // get the current alias from the remote alias list
      const linkedAlias = aliases.find((elem) => elem.name === apiName)
      if (!linkedAlias) {
        this.error(`Dataset alias "${displayName}" does not exist`, {exit: exitCodes.RUNTIME_ERROR})
      }

      if (!linkedAlias.datasetName) {
        this.error(`Dataset alias "${displayName}" is not linked to a dataset`, {
          exit: exitCodes.RUNTIME_ERROR,
        })
      }

      if (force) {
        this.warn(`'--force' used: skipping confirmation, unlinking alias "${displayName}"`)
      } else {
        await this.confirmUnlink(linkedAlias.datasetName)
      }

      const result = await unlinkAlias(projectId, apiName)
      this.log(`Dataset alias ${displayName} unlinked from ${result.datasetName} successfully`)
    } catch (error) {
      if (error instanceof CLIError) throw error
      unlinkAliasDebug('Error unlinking dataset alias', error)
      this.error(
        `Dataset alias unlink failed: ${error instanceof Error ? error.message : String(error)}`,
        {exit: exitCodes.RUNTIME_ERROR},
      )
    }
  }

  private async confirmUnlink(datasetName: string): Promise<void> {
    await input({
      message: `Are you ABSOLUTELY sure you want to unlink this alias from the "${datasetName}" dataset?\n  Type YES/NO:`,
      validate: (input) => {
        const response = input.toLowerCase().trim()
        return (
          response === 'yes' || 'Type YES to confirm or Ctrl + C to cancel dataset alias unlink.'
        )
      },
    })
  }
}
