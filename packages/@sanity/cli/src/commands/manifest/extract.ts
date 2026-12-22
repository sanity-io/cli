import {Flags} from '@oclif/core'
import {CLIError} from '@oclif/core/errors'
import {formatSchemaValidation, SchemaExtractionError} from '@sanity/cli-build/_internal/extract'
import {exitCodes, findProjectRoot, SanityCommand} from '@sanity/cli-core'

import {manifestDebug} from '../../actions/manifest/debug.js'
import {extractManifest} from '../../actions/manifest/extractManifest.js'
import {getStudioBlueprintsFlag} from '../../util/sharedFlags.js'
import {defineCommandTelemetry} from '../../util/telemetry/commandTelemetry.js'
import {withBlueprintResourceBindings} from '../../util/withBlueprintResourceBindings.js'

const description = `
Extract studio configuration as JSON manifest files.

Note: This command is experimental and subject to change. It is currently intended for use with Create only.
`.trim()

export class ExtractManifestCommand extends SanityCommand<typeof ExtractManifestCommand> {
  static override description = description

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %>',
      description: 'Extracts manifests',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --path /public/static',
      description: 'Extracts manifests into /public/static',
    },
  ]

  static override flags = {
    ...getStudioBlueprintsFlag(),
    path: Flags.string({
      default: 'dist/static',
      description: 'Optional path to specify destination directory of the manifest files',
    }),
  }

  static telemetry = defineCommandTelemetry(this.flags, {redact: ['path']})

  public async run(): Promise<void> {
    const {flags} = await this.parse(ExtractManifestCommand)

    try {
      const projectRoot = await findProjectRoot(process.cwd())
      await withBlueprintResourceBindings(
        {blueprints: flags.blueprints, workDir: projectRoot.directory},
        () =>
          extractManifest({
            outPath: flags.path,
            path: projectRoot.path,
            workDir: projectRoot.directory,
          }),
      )
    } catch (error) {
      manifestDebug('Error extracting manifest in command', error)
      if (error instanceof CLIError && error.oclif.exit === exitCodes.USAGE_ERROR) throw error

      if (
        error instanceof SchemaExtractionError &&
        error.validation &&
        error.validation.length > 0
      ) {
        this.output.log(formatSchemaValidation(error.validation))
        this.exit(exitCodes.RUNTIME_ERROR)
      }

      this.error(
        `Failed to extract manifest:\n${error instanceof Error ? error.message : String(error)}`,
        {exit: exitCodes.RUNTIME_ERROR},
      )
    }
  }
}
