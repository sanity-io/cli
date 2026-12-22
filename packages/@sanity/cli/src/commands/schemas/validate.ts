import {Flags} from '@oclif/core'
import {subdebug} from '@sanity/cli-core/debug'
import {exitCodes} from '@sanity/cli-core/ExitCodes'
import {SanityCommand} from '@sanity/cli-core/SanityCommand'

import {getSchemaWorkerEnv} from '../../actions/schema/getSchemaWorkerEnv.js'
import {validateAction} from '../../actions/schema/validateAction.js'
import {getStudioBlueprintsFlag} from '../../util/sharedFlags.js'
import {defineCommandTelemetry} from '../../util/telemetry/commandTelemetry.js'

const debug = subdebug('schema:validate')
export class SchemaValidate extends SanityCommand<typeof SchemaValidate> {
  static override description = 'Validates all schema types specified in a workspace'

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %> --workspace default',
      description: 'Validates all schema types in a Sanity project with more than one workspace',
    },
    {
      command: '<%= config.bin %> <%= command.id %> > report.txt',
      description: 'Save the results of the report into a file',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --level error',
      description: 'Report out only errors',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --debug-metafile-path metafile.json',
      description:
        'Generate a report which can be analyzed with https://esbuild.github.io/analyze/',
    },
  ]

  static override flags = {
    ...getStudioBlueprintsFlag(),
    'debug-metafile-path': Flags.string({
      description:
        'Optional path where a metafile will be written for build analysis. Only written on successful validation. Can be analyzed at https://esbuild.github.io/analyze/',
      helpGroup: 'DEBUG',
    }),
    format: Flags.string({
      default: 'pretty',
      description: 'The output format used to print schema errors and warnings',
      options: ['pretty', 'ndjson', 'json'],
    }),
    level: Flags.string({
      default: 'warning',
      description: 'The minimum level reported out',
      options: ['error', 'warning'],
    }),
    workspace: Flags.string({
      description: 'The name of the workspace to use when validating all schema types',
    }),
  }

  static override hiddenAliases: string[] = ['schema:validate']

  static telemetry = defineCommandTelemetry(this.flags, {redact: ['debug-metafile-path']})

  public async run(): Promise<void> {
    const {flags} = await this.parse(SchemaValidate)

    const workDir = (await this.getProjectRoot()).directory

    const options = {
      debugMetafilePath: flags['debug-metafile-path'],
      format: flags.format,
      level: flags.level as 'error' | 'warning',
      output: this.output,
      workDir,
      workspace: flags.workspace,
    }

    try {
      const workerEnv = await getSchemaWorkerEnv(workDir, flags.blueprints)
      await validateAction(workerEnv ? {...options, workerEnv} : options)
    } catch (error) {
      debug('Error validating schema', error)
      return this.output.error(
        `Error validating schema: ${error instanceof Error ? error.message : String(error)}`,
        {exit: exitCodes.RUNTIME_ERROR},
      )
    }
  }
}
