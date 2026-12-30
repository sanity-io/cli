import {Flags} from '@oclif/core'
import {CLIError, ExitError} from '@oclif/core/errors'
import {exitCodes, SanityCommand, subdebug} from '@sanity/cli-core'
import {requiredWhenUnattended} from '@sanity/cli-core/flags'
import {confirm} from '@sanity/cli-core/ux'

import {deleteSchemaAction} from '../../actions/schema/deleteSchemaAction.js'
import {readSchemaWorkspaces} from '../../actions/schema/readSchemaWorkspaces.js'
import {formatSchemaTarget} from '../../actions/schema/utils/schemaStoreOutStrings.js'
import {parseIds} from '../../actions/schema/utils/schemaStoreValidation.js'
import {resolveBlueprintMode} from '../../actions/targets/blueprintMode.js'
import {resolveCommandTarget} from '../../actions/targets/resolveCommandTarget.js'
import {promptForProject} from '../../prompts/promptForProject.js'
import {getBlueprintsFlag, getDatasetFlag, getProjectIdFlag} from '../../util/sharedFlags.js'
import {defineCommandTelemetry} from '../../util/telemetry/commandTelemetry.js'
import {withBlueprintResourceBindings} from '../../util/withBlueprintResourceBindings.js'

const deleteSchemaDebug = subdebug('schema:delete')
const requiredProjectPermissions = [{grant: 'deployStudio', permission: 'sanity.project'}]

export class DeleteSchemaCommand extends SanityCommand<typeof DeleteSchemaCommand> {
  static override description = 'Delete schema documents by id'

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %> --ids _.schemas.workspaceName',
      description: 'Delete a single schema',
    },
    {
      command:
        '<%= config.bin %> <%= command.id %> --ids _.schemas.workspaceName,_.schemas.otherWorkspace.tag.preview',
      description: 'Delete multiple schemas',
    },
  ]

  static override flags = {
    ...getBlueprintsFlag(),
    ...getProjectIdFlag({
      description: 'Project ID to delete schema from',
      semantics: 'override',
    }),
    ...getDatasetFlag({
      description: 'Delete schemas from a specific dataset',
      semantics: 'specify',
    }),
    'extract-manifest': Flags.boolean({
      allowNo: true,
      default: true,
      description: 'Generate manifest file (disable with --no-extract-manifest)',
      hidden: true,
    }),
    ids: Flags.string({
      description: 'Comma-separated list of schema ids to delete',
      required: true,
    }),
    'manifest-dir': Flags.directory({
      default: './dist/static',
      description: 'Directory containing manifest file',
      hidden: true,
    }),
    verbose: Flags.boolean({
      default: false,
      description: 'Enable verbose logging',
    }),
    yes: requiredWhenUnattended(
      Flags.boolean({
        char: 'y',
        description:
          'Delete schemas without prompting for confirmation. Required in unattended runs.',
      }),
    ),
  }

  static override hiddenAliases: string[] = ['schema:delete']

  static telemetry = defineCommandTelemetry(this.flags, {redact: ['manifest-dir']})

  public async run(): Promise<void> {
    const {flags} = await this.parse(DeleteSchemaCommand)
    const {blueprints, dataset, project, yes} = flags

    deleteSchemaDebug('Running schema delete with flags: %O', flags)

    const ids = parseIds(flags.ids)
    const mode = resolveBlueprintMode(blueprints)
    const target =
      mode === 'blueprints'
        ? await resolveCommandTarget({
            dataset,
            mode,
            needsDataset: true,
            project,
            requiredProjectPermissions,
            unattended: this.isUnattended(),
          })
        : undefined

    try {
      const targets = target
        ? [target]
        : await this.readClassicTargets({blueprints, dataset, project})
      if (targets.length === 0) {
        throw new CLIError(
          dataset
            ? `No Studio workspace uses dataset "${dataset}".`
            : 'No Studio workspaces found.',
        )
      }
      const destinations = targets.map((target) => formatSchemaTarget(target)).join(', ')
      if (!yes) {
        const confirmed = await confirm({
          default: false,
          message: `Delete ${ids.length} schema${ids.length === 1 ? '' : 's'} from ${destinations}?`,
        })

        if (!confirmed) {
          this.log('Schema deletion cancelled')
          this.exit(exitCodes.USER_ABORT)
        }
      }

      this.logToStderr(`Deleting schemas from ${destinations}.`)
      await deleteSchemaAction({
        ids,
        output: this.output,
        targets,
        verbose: flags['verbose'],
      })
    } catch (error) {
      if (error instanceof ExitError) throw error
      if (error instanceof CLIError) {
        this.error(error.message, {exit: exitCodes.RUNTIME_ERROR})
      }

      deleteSchemaDebug('Error deleting schemas', error)
      this.error(
        `Failed to delete schemas: ${error instanceof Error ? error.message : String(error)}`,
        {exit: exitCodes.RUNTIME_ERROR},
      )
    }
  }

  private async readClassicTargets({
    blueprints,
    dataset,
    project,
  }: {
    blueprints?: boolean
    dataset?: string
    project?: string
  }) {
    const {directory, path} = await this.getProjectRoot()
    return withBlueprintResourceBindings({blueprints, workDir: directory}, async (declared) => {
      let projectId = project
      if (!declared && !projectId) {
        projectId = await this.getProjectId({
          fallback: () => promptForProject({requiredPermissions: requiredProjectPermissions}),
        })
      }
      const workspaces = await readSchemaWorkspaces({configPath: path, dataset, workDir: directory})
      if (!projectId) return workspaces

      const datasets = new Set(workspaces.map((workspace) => workspace.dataset))
      return Array.from(datasets, (name) => ({dataset: name, projectId}))
    })
  }
}
