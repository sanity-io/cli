import {Args, Flags} from '@oclif/core'
import {type ProjectRootResult, SanityCommand} from '@sanity/cli-core'
import {startBuildSummary} from '@sanity/workbench-cli/build'
import {getUpgradeNotice} from '@sanity/workbench-cli/notices'

import {buildApp} from '../actions/build/buildApp.js'
import {buildStudio} from '../actions/build/buildStudio.js'
import {resolveBuildProjectRoot} from '../actions/build/resolveBuildProjectRoot.js'
import {shouldAutoUpdate} from '../actions/build/shouldAutoUpdate.js'
import {determineIsApp} from '../util/determineIsApp.js'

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
  }

  public override async getProjectRoot(): Promise<ProjectRootResult> {
    return resolveBuildProjectRoot(await super.getProjectRoot())
  }

  public async run(): Promise<void> {
    const cliConfig = await this.getCliConfig()

    const {flags} = await this.parse(BuildCommand)

    const isApp = determineIsApp(cliConfig)

    const workDir = (await this.getProjectRoot()).directory

    const output = this.output

    const autoUpdatesEnabled = shouldAutoUpdate({cliConfig, flags, output})

    const summarize = startBuildSummary({cliConfig, isApp})
    const upgradeNotice = getUpgradeNotice(cliConfig)
    const buildFunc = isApp ? buildApp : buildStudio
    const {mfManifest} = await buildFunc({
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
