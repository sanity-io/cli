import {Args, Flags} from '@oclif/core'
import {SanityCommand} from '@sanity/cli-core'
import {startBuildSummary} from '@sanity/workbench-cli/build'
import {getUpgradeNotice} from '@sanity/workbench-cli/notices'

import {buildApp} from '../actions/build/buildApp.js'
import {buildStudio} from '../actions/build/buildStudio.js'
import {shouldAutoUpdate} from '../actions/build/shouldAutoUpdate.js'
import {
  assertNoResourceDiscoveryInClassicMode,
  getClassicModeFix,
  resolveStudioBlueprintMode,
} from '../actions/targets/blueprintMode.js'
import {prepareResourceBindings} from '../server/resourceBindings.js'
import {getCliConfigOrBlueprintDefault} from '../util/blueprintCliConfig.js'
import {determineIsApp} from '../util/determineIsApp.js'
import {getBlueprintsFlag} from '../util/sharedFlags.js'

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
    minify: Flags.boolean({
      allowNo: true,
      default: true,
      description: 'Enable/disable minifying of built bundles',
    }),
    'source-maps': Flags.boolean({
      allowNo: true,
      default: false,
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
    ...getBlueprintsFlag({
      description: 'Use the Blueprint the studio is in (the default when one is found)',
    }),
  }

  public async run(): Promise<void> {
    const {flags} = await this.parse(BuildCommand)

    const workDir = (await this.getProjectRoot()).directory

    const studioMode = await resolveStudioBlueprintMode(flags.blueprints, workDir, (message) =>
      this.output.warn(message),
    )
    const {mode} = studioMode
    if (mode === 'classic') {
      await assertNoResourceDiscoveryInClassicMode(workDir, getClassicModeFix(studioMode, workDir))
    }
    const cliConfig =
      mode === 'blueprints'
        ? await getCliConfigOrBlueprintDefault(() => this.getCliConfig(), workDir)
        : await this.getCliConfig()

    const isApp = determineIsApp(cliConfig)

    const output = this.output

    const autoUpdatesEnabled = shouldAutoUpdate({cliConfig, flags, output})

    const summarize = startBuildSummary({cliConfig, isApp})
    const upgradeNotice = getUpgradeNotice(cliConfig)
    const buildFunc = isApp ? buildApp : buildStudio
    // Bakes the bindings into the bundle. Deploy builds leave this out: Brett fills them in.
    const resourceBindingsPlugin =
      mode === 'blueprints'
        ? await prepareResourceBindings(workDir, {showProgress: true})
        : undefined
    const {mfManifest} = await buildFunc({
      additionalPlugins: resourceBindingsPlugin ? [resourceBindingsPlugin] : [],
      autoUpdatesEnabled,
      cliConfig,
      flags,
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
