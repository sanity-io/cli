import {Flags} from '@oclif/core'
import {exitCodes, SanityCommand} from '@sanity/cli-core'

import {listSchemas} from '../../actions/schema/listSchemas.js'
import {readSchemaWorkspaces} from '../../actions/schema/readSchemaWorkspaces.js'
import {schemasListDebug} from '../../actions/schema/utils/debug.js'
import {parseWorkspaceSchemaId} from '../../actions/schema/utils/schemaStoreValidation.js'
import {resolveBlueprintMode} from '../../actions/targets/blueprintMode.js'
import {resolveCommandTarget} from '../../actions/targets/resolveCommandTarget.js'
import {getBlueprintsFlag, getDatasetFlag, getProjectIdFlag} from '../../util/sharedFlags.js'
import {defineCommandTelemetry} from '../../util/telemetry/commandTelemetry.js'
import {withBlueprintResourceBindings} from '../../util/withBlueprintResourceBindings.js'

const description = `
List stored schemas in the Studio workspaces or in the dataset selected in Blueprint mode.

Note: This command is experimental and subject to change.
`.trim()

export class ListSchemaCommand extends SanityCommand<typeof ListSchemaCommand> {
  static override description = description

  static override enableJsonFlag = true

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %>',
      description: 'List all schemas found in any workspace dataset in a table',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --id _.schemas.workspaceName',
      description: 'Get a schema for a given id',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --json',
      description: 'Get stored schemas as pretty-printed json-array',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --json --id _.schemas.workspaceName',
      description: 'Get singular stored schema as pretty-printed json-object',
    },
  ]

  static override flags = {
    ...getBlueprintsFlag(),
    ...getDatasetFlag({
      description: 'Dataset to list schemas from in Blueprint mode',
      hidden: true,
      semantics: 'specify',
    }),
    ...getProjectIdFlag({
      description: 'Project to list schemas from in Blueprint mode',
      hidden: true,
      semantics: 'specify',
    }),
    'extract-manifest': Flags.boolean({
      allowNo: true,
      default: true,
      description: 'Regenerate manifest before listing (use --no-extract-manifest to skip)',
      hidden: true,
    }),
    id: Flags.string({
      description: 'Fetch a single schema by id',
      helpValue: '<schema_id>',
    }),
    'manifest-dir': Flags.directory({
      default: './dist/static',
      description: 'Directory containing manifest file',
      helpValue: '<directory>',
      hidden: true,
    }),
  }

  static override hiddenAliases: string[] = ['schema:list']

  static telemetry = defineCommandTelemetry(this.flags, {redact: ['manifest-dir']})

  public async run(): Promise<void> {
    const {flags} = await this.parse(ListSchemaCommand)
    const errors: string[] = []
    const id = parseWorkspaceSchemaId(errors, flags.id)?.schemaId
    if (errors.length > 0) {
      this.error(`Invalid arguments:\n${errors.map((error) => `  - ${error}`).join('\n')}`, {
        exit: exitCodes.USAGE_ERROR,
      })
    }

    const mode = resolveBlueprintMode(flags.blueprints)
    if (mode === 'classic' && (flags.project || flags.dataset)) {
      const message = flags.blueprints
        ? 'No Blueprint found in this checkout. Run `sanity blueprints config --edit` to link a Stack before using `--project` or `--dataset`.'
        : 'The `--project` and `--dataset` flags require Blueprint mode. In Classic mode, schemas are listed from the Studio workspaces.'
      this.error(message, {exit: exitCodes.USAGE_ERROR})
    }

    const target =
      mode === 'blueprints'
        ? await resolveCommandTarget({
            dataset: flags.dataset,
            mode,
            needsDataset: true,
            project: flags.project,
            unattended: this.isUnattended(),
          })
        : undefined

    try {
      const targets = target ? [target] : await this.readClassicWorkspaces(flags.blueprints)
      await listSchemas({
        id,
        json: !!flags.json,
        output: this.output,
        targets,
      })
    } catch (error) {
      schemasListDebug('Failed to list schemas', error)

      const errorMessage = error instanceof Error ? error.message : String(error)
      this.error(`Failed to list schemas:\n${errorMessage}`, {exit: exitCodes.RUNTIME_ERROR})
    }
  }

  private async readClassicWorkspaces(blueprints?: boolean) {
    const {directory, path} = await this.getProjectRoot()
    return withBlueprintResourceBindings({blueprints, workDir: directory}, () =>
      readSchemaWorkspaces({configPath: path, workDir: directory}),
    )
  }
}
