import {Flags} from '@oclif/core'
import {CLIError} from '@oclif/core/errors'
import {exitCodes, SanityCommand, subdebug} from '@sanity/cli-core'
import {requiredWhenUnattended} from '@sanity/cli-core/flags'
import {confirm} from '@sanity/cli-core/ux'

import {getLinkedStudioProjectId} from '../../actions/projects/getLinkedStudioProjectId.js'
import {deleteSchemaAction} from '../../actions/schema/deleteSchemaAction.js'
import {readSchemaWorkspaces} from '../../actions/schema/readSchemaWorkspaces.js'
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
      command: '<%= config.bin %> <%= command.id %> --ids sanity.workspace.schema.workspaceName',
      description: 'Delete a single schema',
    },
    {
      command:
        '<%= config.bin %> <%= command.id %> --ids sanity.workspace.schema.workspaceName,prefix.sanity.workspace.schema.otherWorkspace',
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
        description: 'Delete schemas without prompting for confirmation',
      }),
    ),
  }

  static override hiddenAliases: string[] = ['schema:delete']

  static telemetry = defineCommandTelemetry(this.flags, {redact: ['manifest-dir']})

  public async run(): Promise<void> {
    const {flags} = await this.parse(DeleteSchemaCommand)
    const {dataset, yes} = flags

    deleteSchemaDebug('Running schema delete with flags: %O', flags)

    const ids = parseIds(flags.ids)
    const mode = resolveBlueprintMode(flags.blueprints)
    const target =
      mode === 'blueprints'
        ? await resolveCommandTarget({
            dataset,
            mode,
            needsDataset: true,
            project: flags.project,
            requiredProjectPermissions,
            unattended: this.isUnattended(),
          })
        : undefined

    if (!yes) {
      const destination = target
        ? ` from dataset "${target.dataset}" in project "${target.projectId}"`
        : ''
      const confirmed = await confirm({
        default: false,
        message: `Delete ${ids.length} schema${ids.length === 1 ? '' : 's'}${destination}?`,
      })

      if (!confirmed) {
        this.log('Schema deletion cancelled')
        this.exit(exitCodes.USER_ABORT)
      }
    }

    try {
      const {datasets, projectId} = target
        ? {datasets: [target.dataset], projectId: target.projectId}
        : await this.readClassicTarget(dataset, flags.blueprints)
      if (datasets.length > 0)
        this.logToStderr(
          `Deleting schemas in project "${projectId}" from datasets ${datasets.map((name) => `"${name}"`).join(', ')}.`,
        )
      await deleteSchemaAction({
        datasets,
        ids,
        output: this.output,
        projectId,
        verbose: flags['verbose'],
      })
    } catch (error) {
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

  private async readClassicTarget(dataset?: string, blueprints?: boolean) {
    const {directory, path, type} = await this.getProjectRoot()
    return withBlueprintResourceBindings({blueprints, workDir: directory}, async (declared) => {
      const projectId = await this.getProjectId({
        fallback: async () =>
          (declared && type === 'studio'
            ? await getLinkedStudioProjectId(directory, dataset)
            : undefined) ?? promptForProject({requiredPermissions: requiredProjectPermissions}),
      })
      const workspaces = await readSchemaWorkspaces({configPath: path, dataset, workDir: directory})
      return {datasets: workspaces.map((workspace) => workspace.dataset), projectId}
    })
  }
}
