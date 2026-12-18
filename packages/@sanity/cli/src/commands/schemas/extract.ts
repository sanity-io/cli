import {access} from 'node:fs/promises'
import {dirname, resolve} from 'node:path'

import {Flags} from '@oclif/core'
import {
  type CliConfig,
  exitCodes,
  getCliConfig,
  isNotFoundError,
  SanityCommand,
} from '@sanity/cli-core'
import {confirm} from '@sanity/cli-core/ux'

import {extractSchema} from '../../actions/schema/extractSchema.js'
import {getExtractOptions} from '../../actions/schema/getExtractOptions.js'
import {watchExtractSchema} from '../../actions/schema/watchExtractSchema.js'
import {withSchemaResourceBindings} from '../../actions/schema/withSchemaResourceBindings.js'
import {hasBlueprintConfig} from '../../util/checkoutBlueprint.js'
import {getStudioBlueprintsFlag} from '../../util/sharedFlags.js'
import {defineCommandTelemetry} from '../../util/telemetry/commandTelemetry.js'

const description = `
Extract a JSON representation of a Sanity schema within a Studio context.

Note: This command is experimental and subject to change.
`.trim()

export class ExtractSchemaCommand extends SanityCommand<typeof ExtractSchemaCommand> {
  static override description = description

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %> --workspace default',
      description: 'Extracts schema types in a Sanity project with more than one workspace',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --watch',
      description: 'Watch mode - re-extract on changes',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --watch --watch-patterns "lib/**/*.ts"',
      description: 'Watch with custom glob patterns',
    },
  ]

  static override flags = {
    ...getStudioBlueprintsFlag(),
    'config-path': Flags.string({
      description: 'Path to the Sanity Studio config file',
      helpValue: '<path>',
    }),
    'enforce-required-fields': Flags.boolean({
      description: 'Makes the schema generated treat fields marked as required as non-optional',
    }),
    force: Flags.boolean({
      description: 'Overwrite an existing schema file',
    }),
    format: Flags.string({
      default: 'groq-type-nodes',
      description: 'Output format (currently only groq-type-nodes)',
      helpValue: '<format>',
    }),
    path: Flags.string({
      description: 'Optional path to specify destination of the schema file',
    }),
    watch: Flags.boolean({
      description: 'Enable watch mode to re-extract schema on file changes',
    }),
    'watch-patterns': Flags.string({
      description: 'Additional glob pattern(s) to watch (can be specified multiple times)',
      helpValue: '<glob>',
      multiple: true,
    }),
    workspace: Flags.string({
      description: 'The name of the workspace to generate a schema for',
      helpValue: '<name>',
    }),
  }

  static override hiddenAliases: string[] = ['schema:extract']

  static telemetry = defineCommandTelemetry(this.flags, {
    redact: ['config-path', 'path', 'watch-patterns'],
  })

  public async run(): Promise<{close?: () => Promise<void>} | void> {
    const {flags} = await this.parse(ExtractSchemaCommand)
    const configPath = flags['config-path'] && resolve(flags['config-path'])
    const projectRoot = configPath
      ? {directory: dirname(configPath), path: configPath, type: 'studio' as const}
      : await this.getProjectRoot()

    let cliConfig: CliConfig
    try {
      cliConfig = await getCliConfig(projectRoot.directory)
    } catch (err) {
      if (!isNotFoundError(err)) throw err
      const blueprintStudio =
        flags.blueprints !== false &&
        projectRoot.type === 'studio' &&
        hasBlueprintConfig(projectRoot.directory)
      if (!configPath && !blueprintStudio) throw err
      cliConfig = {}
    }

    const {schemaExtraction} = cliConfig
    const extractOptions = getExtractOptions({
      flags,
      projectRoot,
      schemaExtraction,
    })

    const outputExists = await access(extractOptions.outputPath).then(
      () => true,
      () => false,
    )
    if (outputExists && !flags.force) {
      if (this.isUnattended()) {
        this.error(
          `Schema file already exists at "${extractOptions.outputPath}". Pass \`--force\` to overwrite it.`,
          {exit: exitCodes.USAGE_ERROR},
        )
      }

      const shouldOverwrite = await confirm({
        default: false,
        message: `Schema file already exists at "${extractOptions.outputPath}". Overwrite it?`,
      })

      if (!shouldOverwrite) {
        this.output.log('Schema extraction cancelled')
        return this.exit(exitCodes.USER_ABORT)
      }
    }

    const extract = flags.watch ? watchExtractSchema : extractSchema
    return withSchemaResourceBindings(
      {blueprints: flags.blueprints, configPath, workDir: projectRoot.directory},
      async () => extract({extractOptions, output: this.output}),
    )
  }
}
