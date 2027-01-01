import {stat} from 'node:fs/promises'
import path from 'node:path'
import {styleText} from 'node:util'

import {Flags} from '@oclif/core'
import {exitCodes} from '@sanity/cli-core'
import {ProjectRootNotFoundError} from '@sanity/cli-core/errors'
import {SanityCommand} from '@sanity/cli-core/SanityCommand'
import {confirm, logSymbols} from '@sanity/cli-core/ux'

import {type Level} from '../../actions/documents/types.js'
import {validateDocuments} from '../../actions/documents/validate.js'
import {reporters} from '../../actions/documents/validation/reporters/index.js'
import {resolveBlueprintMode} from '../../actions/targets/blueprintMode.js'
import {resolveCommandTarget} from '../../actions/targets/resolveCommandTarget.js'
import {readDatasetTarget, readProjectTarget} from '../../actions/targets/targetEnvironment.js'
import {loadOptionalCliConfig} from '../../util/loadOptionalCliConfig.js'
import {getBlueprintsFlag, getDatasetFlag, getProjectIdFlag} from '../../util/sharedFlags.js'
import {defineCommandTelemetry} from '../../util/telemetry/commandTelemetry.js'
import {withBlueprintResourceBindings} from '../../util/withBlueprintResourceBindings.js'

export class ValidateDocumentsCommand extends SanityCommand<typeof ValidateDocumentsCommand> {
  static description = 'Validate documents in a dataset against the studio schema'

  static examples = [
    {
      command: '<%= config.bin %> <%= command.id %> --workspace default',
      description: 'Validates all documents in a Sanity project with more than one workspace',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --workspace default --dataset staging',
      description: 'Override the dataset specified in the workspace',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --yes > report.txt',
      description: 'Save the results of the report into a file',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --level info',
      description: 'Report out info level validation markers too',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --project abc123 --dataset production',
      description: 'Validate documents in a specific project and dataset',
    },
  ]

  static flags = {
    ...getBlueprintsFlag(),
    ...getProjectIdFlag({
      description:
        'Override the project ID used. By default, this is derived from the given workspace',
      semantics: 'specify',
    }),
    ...getDatasetFlag({
      description:
        'Override the dataset used. By default, this is derived from the given workspace',
      semantics: 'specify',
    }),
    file: Flags.string({
      description:
        'Path to an NDJSON file or tar archive containing an NDJSON file (optionally gzip-compressed)',
    }),
    format: Flags.string({
      description:
        'The output format used to print the found validation markers and report progress',
      options: ['json', 'ndjson', 'pretty'],
    }),
    level: Flags.custom<Level>({
      default: 'warning',
      description: 'The minimum level reported. Defaults to warning',
      options: ['error', 'warning', 'info'],
    })(),
    'max-custom-validation-concurrency': Flags.integer({
      default: 5,
      description: 'Specify how many custom validators can run concurrently',
    }),
    'max-fetch-concurrency': Flags.integer({
      default: 25,
      description: 'Specify how many `client.fetch` requests are allowed to run concurrently',
    }),
    workspace: Flags.string({
      description: 'The name of the workspace to use when downloading and validating all documents',
    }),
    yes: Flags.boolean({
      char: 'y',
      default: false,
      description: 'Skips the first confirmation prompt',
    }),
  }

  static override hiddenAliases: string[] = ['document:validate']

  static telemetry = defineCommandTelemetry(this.flags, {redact: ['file']})

  public async run(): Promise<void> {
    const {flags} = await this.parse(ValidateDocumentsCommand)
    const {
      blueprints,
      dataset,
      file,
      format,
      level,
      'max-custom-validation-concurrency': maxCustomValidationConcurrency,
      'max-fetch-concurrency': maxFetchConcurrency,
      project: projectId,
      workspace,
    } = flags
    const mode = resolveBlueprintMode(blueprints)
    const unattendedMode = this.isUnattended()

    let workDir: string
    let studioHost: string | undefined
    try {
      const root = await this.getProjectRoot()
      workDir = root.directory
      if (mode === 'classic') {
        studioHost = (await loadOptionalCliConfig(() => this.getCliConfig())).studioHost
      }
    } catch (err) {
      if (err instanceof ProjectRootNotFoundError) {
        return this.output.error(
          'This command must be run from within a Sanity project directory (requires studio schema for validation)',
          {exit: exitCodes.RUNTIME_ERROR},
        )
      }
      throw err
    }

    let ndjsonFilePath: string | undefined
    if (file) {
      const filePath = path.resolve(workDir, file)

      let fileStat
      try {
        fileStat = await stat(filePath)
      } catch {
        return this.output.error(
          `File not found: ${file}. Pass an existing NDJSON file or tar archive with \`--file <path>\`.`,
          {exit: exitCodes.USAGE_ERROR},
        )
      }

      if (!fileStat.isFile()) {
        return this.output.error(
          `Invalid file path: ${file} is not a file. Pass an NDJSON file or tar archive with \`--file <path>\`.`,
          {exit: exitCodes.USAGE_ERROR},
        )
      }

      ndjsonFilePath = filePath
    }

    if (!unattendedMode) {
      this.output.log(
        `${styleText('yellow', `${logSymbols.warning} Warning:`)} This command ${
          file
            ? 'reads all documents from your input file'
            : 'downloads all documents from your dataset'
        } and processes them through your local schema within a ` +
          `simulated browser environment.\n`,
      )
      this.output.log(`Potential pitfalls:\n`)
      this.output.log(
        `- Processes all documents locally (excluding assets). Large datasets may require more resources.`,
      )
      this.output.log(
        `- Executes all custom validation functions. Some functions may need to be refactored for compatibility.`,
      )
      this.output.log(
        `- Not all standard browser features are available and may cause issues while loading your Studio.`,
      )
      this.output.log(
        `- Adheres to document permissions. Ensure this account can see all desired documents.`,
      )
      if (file) {
        this.output.log(
          `- Checks for missing document references against the live dataset if not found in your file.`,
        )
      }

      const datasetLabel = dataset ? `dataset "${dataset}"` : 'the selected dataset'
      const confirmed = await confirm({
        default: true,
        message: file
          ? 'Validate documents from the input file?'
          : `Validate documents in ${datasetLabel}?`,
      })

      if (!confirmed) {
        this.output.log('Validation cancelled')
        return this.exit(exitCodes.USER_ABORT)
      }
    }

    const target =
      mode === 'blueprints'
        ? await resolveCommandTarget({
            dataset,
            mode,
            needsDataset: true,
            project: projectId,
            unattended: unattendedMode,
          })
        : {dataset: readDatasetTarget(dataset), projectId: readProjectTarget(projectId)}

    try {
      const overallLevel = await withBlueprintResourceBindings(
        {blueprints: flags.blueprints, workDir},
        () =>
          validateDocuments({
            dataset: target.dataset,
            level,
            maxCustomValidationConcurrency,
            maxFetchConcurrency,
            ndjsonFilePath,
            projectId: target.projectId,
            reporter: (worker) => {
              const reporter =
                format && format in reporters
                  ? reporters[format as keyof typeof reporters]
                  : reporters.pretty

              return reporter({
                flags: {...flags, dataset: target.dataset, project: target.projectId},
                output: this.output,
                worker,
              })
            },
            studioHost,
            workDir,
            workspace,
          }),
      )

      if (overallLevel === 'error') {
        return this.exit(exitCodes.RUNTIME_ERROR)
      }
    } catch (err) {
      return this.output.error(err instanceof Error ? err.message : String(err), {
        exit: exitCodes.RUNTIME_ERROR,
      })
    }
  }
}
