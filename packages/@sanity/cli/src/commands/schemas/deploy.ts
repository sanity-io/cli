import {styleText} from 'node:util'

import {Flags} from '@oclif/core'
import {CLIError} from '@oclif/core/errors'
import {formatSchemaValidation, SchemaExtractionError} from '@sanity/cli-build/_internal/extract'
import {exitCodes, SanityCommand} from '@sanity/cli-core'

import {deploySchemas} from '../../actions/schema/deploySchemas.js'
import {schemasDeployDebug} from '../../actions/schema/utils/debug.js'
import {parseTag} from '../../actions/schema/utils/schemaStoreValidation.js'
import {resolveBlueprintMode} from '../../actions/targets/blueprintMode.js'
import {getBlueprintsFlag} from '../../util/sharedFlags.js'
import {defineCommandTelemetry} from '../../util/telemetry/commandTelemetry.js'
import {withBlueprintResourceBindings} from '../../util/withBlueprintResourceBindings.js'

const description = `
Deploy schema documents into workspace datasets.

Note: This command is experimental and subject to change.

Regenerates a manifest file by default. To re-use an existing manifest, use --no-extract-manifest.
`.trim()

export class DeploySchemaCommand extends SanityCommand<typeof DeploySchemaCommand> {
  static override description = description

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %>',
      description: 'Deploy all workspace schemas',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --workspace default',
      description: 'Deploy the schema for only the workspace "default"',
    },
  ]

  static override flags = {
    ...getBlueprintsFlag(),
    'extract-manifest': Flags.boolean({
      allowNo: true,
      default: true,
      description: 'Regenerate manifest before deploying (use --no-extract-manifest to skip)',
    }),
    'manifest-dir': Flags.directory({
      default: './dist/static',
      description: 'Directory containing manifest file',
      helpValue: '<directory>',
    }),
    tag: Flags.string({
      description: 'Add a tag suffix to the schema id',
      helpValue: '<tag>',
      parse: parseTag,
    }),
    verbose: Flags.boolean({
      default: false,
      description: 'Print detailed information during deployment',
    }),
    workspace: Flags.string({
      description: 'The name of the workspace to deploy a schema for',
      helpValue: '<name>',
      parse: async (input) => {
        if (!input) {
          throw new CLIError(
            'Workspace name cannot be empty. Pass a value with `--workspace <name>`.',
            {exit: exitCodes.USAGE_ERROR},
          )
        }
        return input
      },
    }),
  }

  static override hiddenAliases: string[] = ['schema:deploy']

  static telemetry = defineCommandTelemetry(this.flags, {redact: ['manifest-dir']})

  public async run(): Promise<void> {
    const {flags} = await this.parse(DeploySchemaCommand)
    const {tag, workspace} = flags

    if (resolveBlueprintMode(flags.blueprints) === 'blueprints') {
      this.error(
        'Blueprints mode is active. To deploy a schema managed by your Blueprint, run `sanity blueprints plan` to preview the change and `sanity blueprints deploy` to apply it. To deploy a standalone Studio schema, rerun with `--no-blueprints`.',
        {exit: exitCodes.USAGE_ERROR},
      )
    }

    try {
      const workDir = (await this.getProjectRoot()).directory

      await withBlueprintResourceBindings(() =>
        deploySchemas({
          tag,
          verbose: flags['verbose'],
          workDir,
          workspaceName: workspace,
        }),
      )

      this.log(
        `${styleText('gray', '↳ List deployed schemas with:')} ${styleText('cyan', 'sanity schema list')}`,
      )
    } catch (error) {
      if (
        error instanceof SchemaExtractionError &&
        error.validation &&
        error.validation.length > 0
      ) {
        this.output.log(formatSchemaValidation(error.validation))
        this.exit(exitCodes.RUNTIME_ERROR)
      }

      schemasDeployDebug('Failed to deploy schemas', error)
      const errorMessage = error instanceof Error ? error.message : String(error)
      this.error(`Failed to deploy schemas:\n${errorMessage}`, {exit: exitCodes.RUNTIME_ERROR})
    }
  }
}
