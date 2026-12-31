import {styleText} from 'node:util'

import {Flags} from '@oclif/core'
import {type CliConfig, exitCodes, SanityCommand} from '@sanity/cli-core'
import {isWorkbenchApp} from '@sanity/workbench-cli'
import {type DevSummary} from '@sanity/workbench-cli/dev'

import {devAction} from '../actions/dev/devAction.js'
import {devDebug} from '../actions/dev/devDebug.js'
import {resolveStudioCommand} from '../actions/targets/resolveStudioCommand.js'
import {determineIsApp} from '../util/determineIsApp.js'
import {getStudioCommandFlags} from '../util/sharedFlags.js'
import {defineCommandTelemetry} from '../util/telemetry/commandTelemetry.js'
import {toStderrOutput} from '../util/toStderrOutput.js'

/**
 * Workbench apps never load in the Sanity dashboard, so `--load-in-dashboard`
 * has no effect for them. The flag is defaulted later in `run`, so an
 * `undefined` value here still means the user never passed it.
 */
export function shouldWarnDashboardFlagIgnored(
  cliConfig: CliConfig | undefined,
  loadInDashboard: boolean | undefined,
): boolean {
  return isWorkbenchApp(cliConfig?.app) && loadInDashboard !== undefined
}

export class DevCommand extends SanityCommand<typeof DevCommand> {
  static override description = 'Start a local development server with live reloading'

  static override enableJsonFlag = true

  static override examples = [
    '<%= config.bin %> <%= command.id %> --host=0.0.0.0',
    '<%= config.bin %> <%= command.id %> --port=1942',
    '<%= config.bin %> <%= command.id %> --load-in-dashboard',
    '<%= config.bin %> <%= command.id %> --json',
  ]

  static override flags = {
    'auto-updates': Flags.boolean({
      allowNo: true,
      description: 'Automatically update Sanity Studio dependencies',
    }),
    host: Flags.string({
      description: 'Local network interface to listen on (default: localhost)',
    }),
    json: Flags.boolean({
      char: 'j',
      default: false,
      description: 'Output the result as JSON',
    }),
    'load-in-dashboard': Flags.boolean({
      allowNo: true,
      description: 'Load the app/studio in the Sanity dashboard',
    }),
    port: Flags.string({
      description: 'TCP port to start server on (default: 3333)',
    }),
    ...getStudioCommandFlags(),
  }

  static telemetry = defineCommandTelemetry(this.flags, {redact: ['studio']})

  public async run(): Promise<{close?: () => Promise<void>; summary?: DevSummary}> {
    const {flags} = await this.parse(DevCommand)
    const output = flags.json ? toStderrOutput(this.output) : this.output

    const {blueprintDirectory, cliConfig, mode, onStackResolved, workDir} =
      await resolveStudioCommand({
        blueprints: flags.blueprints,
        command: this,
        commandId: 'dev',
        studioName: flags.studio,
        warn: (message) => output.warn(message),
      })
    const isApp = determineIsApp(cliConfig)

    if (shouldWarnDashboardFlagIgnored(cliConfig, flags['load-in-dashboard'])) {
      output.warn(
        'Apps using `defineApplication` always run in the local Dashboard. Remove the --load-in-dashboard flag from your command.',
      )
    }

    // load-in-dashboard is defaulted to true for apps.
    if (isApp && flags['load-in-dashboard'] === undefined) {
      flags['load-in-dashboard'] = true
    } else if (flags['load-in-dashboard'] === undefined) {
      // For non-apps, load-in-dashboard is defaulted to false.
      flags['load-in-dashboard'] = false
    }

    try {
      const result = await devAction({
        blueprintDirectory,
        blueprintMode: mode,
        cliConfig,
        flags,
        isApp,
        onStackResolved,
        output,
        workDir,
      })
      return result
    } catch (error) {
      devDebug(`Failed to start dev server`, error)
      this.output.error(
        styleText(['red', 'bgBlack'], `Failed to start dev server: ${error.message}`),
        {
          exit: exitCodes.RUNTIME_ERROR,
        },
      )
    }
  }

  protected override toSuccessJson(result: {summary?: DevSummary}): DevSummary | undefined {
    return result.summary
  }
}
