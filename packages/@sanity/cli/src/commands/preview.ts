import path from 'node:path'

import {Args, Flags} from '@oclif/core'
import {exitCodes, SanityCommand, subdebug} from '@sanity/cli-core'

import {previewAction} from '../actions/preview/previewAction.js'
import {resolveStudioCommand} from '../actions/targets/resolveStudioCommand.js'
import {type PreviewServer} from '../server/previewServer.js'
import {getStudioCommandFlags} from '../util/sharedFlags.js'
import {defineCommandTelemetry} from '../util/telemetry/commandTelemetry.js'

export const previewDebug = subdebug('preview')

export class PreviewCommand extends SanityCommand<typeof PreviewCommand> {
  static override args = {
    outputDir: Args.directory({description: 'Output directory'}),
  }

  static override deprecateAliases = true

  static override description = 'Start a local server to preview a production build'

  static override examples = [
    '<%= config.bin %> <%= command.id %> --host=0.0.0.0',
    '<%= config.bin %> <%= command.id %> --port=1942',
    '<%= config.bin %> <%= command.id %> some/build-output-dir',
  ]

  static override flags = {
    host: Flags.string({
      description: 'Local network interface to listen on (default: localhost)',
    }),
    port: Flags.string({
      description: 'TCP port to start server on (default: 3333)',
    }),
    ...getStudioCommandFlags(),
  }
  static override hiddenAliases: string[] = ['start']

  static telemetry = defineCommandTelemetry(this.flags, {redact: ['studio']})

  public async run(): Promise<PreviewServer | {close: () => Promise<void>} | void> {
    const {args, flags} = await this.parse(PreviewCommand)

    const {blueprintDirectory, cliConfig, mode, onStackResolved, workDir} =
      await resolveStudioCommand({
        blueprints: flags.blueprints,
        command: this,
        commandId: 'preview',
        studioName: flags.studio,
        warn: (message) => this.output.warn(message),
      })

    const {outputDir} = args

    const defaultRootDir = path.resolve(path.join(workDir, 'dist'))
    const outDir = path.resolve(outputDir || defaultRootDir)

    try {
      return await previewAction({
        blueprintDirectory,
        blueprintMode: mode,
        cliConfig,
        flags,
        onStackResolved,
        outDir,
        output: this.output,
        workDir,
      })
    } catch (error: unknown) {
      const suggestions =
        error instanceof Error && error.name === 'BUILD_NOT_FOUND'
          ? [
              '`sanity build` to create a production build',
              '`sanity dev` to run a development server',
            ]
          : undefined

      const message = error instanceof Error ? error.message : String(error)
      this.output.error(`Failed to start preview server: ${message}`, {
        exit: exitCodes.RUNTIME_ERROR,
        suggestions,
      })
    }
  }
}
