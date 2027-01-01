import {Args, Flags} from '@oclif/core'
import {SanityCommand} from '@sanity/cli-core'
import {startBuildSummary} from '@sanity/workbench-cli/build'
import {getUpgradeNotice} from '@sanity/workbench-cli/notices'

import {buildApp} from '../actions/build/buildApp.js'
import {buildStudio} from '../actions/build/buildStudio.js'
import {shouldAutoUpdate} from '../actions/build/shouldAutoUpdate.js'
import {resolveStudioCommand} from '../actions/targets/resolveStudioCommand.js'
import {prepareResourceBindings} from '../server/resourceBindings.js'
import {determineIsApp} from '../util/determineIsApp.js'
import {getStudioCommandFlags} from '../util/sharedFlags.js'
import {defineCommandTelemetry} from '../util/telemetry/commandTelemetry.js'

export class BuildCommand extends SanityCommand<typeof BuildCommand> {
  static override args = {
    outputDir: Args.directory({description: 'Output directory'}),
  }

  static override description = 'Build Sanity Studio into a static bundle'

  static override examples = [
    '<%= config.bin %> <%= command.id %>',
    '<%= config.bin %> <%= command.id %> --no-minify --source-maps',
  ]

  static override flags = {
    'auto-updates': Flags.boolean({
      allowNo: true,
      description: 'Enable/disable auto updates of studio versions',
    }),
    // No oclif defaults: an omitted flag falls back to the blueprint's defineStudio, then the default
    minify: Flags.boolean({
      allowNo: true,
      description: 'Enable/disable minifying of built bundles',
    }),
    'source-maps': Flags.boolean({
      allowNo: true,
      description: 'Enable source maps for built bundles (increases size of bundle)',
    }),
    stats: Flags.boolean({
      default: false,
      description: 'Show stats about the built bundles',
    }),
    yes: Flags.boolean({
      char: 'y',
      default: false,
      description:
        'Unattended mode, answers "yes" to any "yes/no" prompt and otherwise uses defaults',
    }),
    ...getStudioCommandFlags(),
  }

  static telemetry = defineCommandTelemetry(this.flags, {redact: ['studio']})

  public async run(): Promise<void> {
    const {flags} = await this.parse(BuildCommand)

    const {blueprintDirectory, cliConfig, mode, onStackResolved, studio, workDir} =
      await resolveStudioCommand({
        blueprints: flags.blueprints,
        command: this,
        commandId: 'build',
        studioName: flags.studio,
        warn: (message) => this.output.warn(message),
      })
    const buildFlags = {
      ...flags,
      minify: flags.minify ?? studio?.minify ?? true,
      'source-maps': flags['source-maps'] ?? studio?.sourceMap ?? false,
    }

    const isApp = determineIsApp(cliConfig)

    const output = this.output

    const autoUpdatesEnabled = shouldAutoUpdate({cliConfig, flags: buildFlags, output})

    const summarize = startBuildSummary({cliConfig, isApp})
    const upgradeNotice = getUpgradeNotice(cliConfig)
    const buildFunc = isApp ? buildApp : buildStudio
    // Bakes the bindings into the bundle. Deploy builds leave this out: Brett fills them in.
    const additionalPlugins =
      mode === 'blueprints'
        ? [
            await prepareResourceBindings(workDir, {
              blueprintDirectory,
              onStackResolved,
              showProgress: true,
            }),
          ]
        : []
    const {mfManifest} = await buildFunc({
      additionalPlugins,
      autoUpdatesEnabled,
      cliConfig,
      flags: buildFlags,
      outDir: this.args.outputDir,
      output,
      workDir,
    })

    // A Dashboard build without a manifest stopped at the version mismatch prompt.
    if (summarize && mfManifest) output.log(await summarize())

    const upgrade = await upgradeNotice
    if (upgrade) output.log(upgrade.text)
  }
}
