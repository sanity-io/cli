import {dirname, resolve} from 'node:path'

import {CLIError} from '@oclif/core/errors'
import {type CliConfig, exitCodes, getCliConfig, tryFindStudioConfigPath} from '@sanity/cli-core'

import {getBlueprintStudioCliConfig} from '../../util/blueprintCliConfig.js'
import {findBlueprintStudio} from '../../util/blueprintStudio.js'
import {findCheckoutBlueprintFile} from '../../util/checkoutBlueprint.js'
import {getProjectEnvMode, injectProjectEnv} from '../../util/projectEnv.js'
import {getStudioCommandWorkDir, resolveStudioCommandConfig} from './blueprintMode.js'

interface StudioCommandOptions {
  blueprints: boolean | undefined
  command: {
    getCliConfig(): Promise<CliConfig>
    getProjectRoot(): Promise<{directory: string}>
  }
  commandId: string
  studioName: string | undefined
  warn: (message: string) => void
}

export async function resolveStudioCommand(options: StudioCommandOptions) {
  const {blueprints, command, commandId, studioName, warn} = options

  if (studioName === undefined) {
    const workDir = await getStudioCommandWorkDir(command)
    const config = await resolveStudioCommandConfig({
      blueprints,
      loadCliConfig: () => command.getCliConfig(),
      warn,
      workDir,
    })
    return {...config, workDir}
  }

  if (blueprints === false) {
    throw new CLIError(
      '`--studio` requires Blueprints mode. Remove `--no-blueprints` or unset `SANITY_CLI_BLUEPRINTS_ENABLED`.',
      {exit: exitCodes.USAGE_ERROR},
    )
  }

  const lookup = await findBlueprintStudio(process.cwd(), studioName)
  if (lookup.status === 'missing') {
    throw new CLIError(
      'No Blueprint found. Run this command from the directory containing your Blueprint to use `--studio`.',
      {exit: exitCodes.USAGE_ERROR},
    )
  }
  if (lookup.status === 'unreadable') {
    throw new CLIError(`Could not load Blueprint at ${lookup.blueprintPath}.\n${lookup.error}`, {
      exit: exitCodes.USAGE_ERROR,
    })
  }

  if (lookup.status === 'ambiguous') {
    throw new CLIError(
      `Several resources in ${lookup.blueprintPath} are named "${studioName}". Give each resource a unique name and rerun with the Studio name.`,
      {exit: exitCodes.USAGE_ERROR},
    )
  }

  const {blueprintPath, studio} = lookup
  if (!studio) {
    throw new CLIError(
      `"${studioName}" does not name a Studio resource in ${blueprintPath}. Pass the name from a \`defineStudio\` declaration.`,
      {exit: exitCodes.USAGE_ERROR},
    )
  }

  const blueprintDirectory = dirname(blueprintPath)
  const workDir = resolve(blueprintDirectory, studio.root)
  if (!(await tryFindStudioConfigPath(workDir))) {
    throw new CLIError(
      `No Studio config found at ${workDir}. Set the \`root\` of "${studioName}" to the directory containing its \`sanity.config.*\`.`,
      {exit: exitCodes.USAGE_ERROR},
    )
  }

  if (findCheckoutBlueprintFile(workDir) !== blueprintPath) {
    throw new CLIError(
      `The root of "${studioName}" is outside the scope of ${blueprintPath}. Set its \`root\` to a Studio in this Blueprint.`,
      {exit: exitCodes.USAGE_ERROR},
    )
  }

  injectProjectEnv(getProjectEnvMode(commandId), commandId, workDir, warn)
  const cliConfig = await getBlueprintStudioCliConfig({
    loadCliConfig: () => getCliConfig(workDir),
    studio,
    warn,
  })
  return {blueprintDirectory, cliConfig, mode: 'blueprints' as const, studio, workDir}
}
