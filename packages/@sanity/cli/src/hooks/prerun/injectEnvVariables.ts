import {type Hook} from '@oclif/core'
import {CLIError} from '@oclif/core/errors'
import {warn} from '@oclif/core/ux'
import {exitCodes, findProjectRoot, getCliConfig, type ProjectRootResult} from '@sanity/cli-core'

import {
  EnvLoadError,
  getProjectEnvMode,
  injectProjectEnv,
  withProjectEnv,
} from '../../util/projectEnv.js'
import {hasStudioSelector} from './hasStudioSelector.js'

export const injectEnvVariables: Hook.Prerun = async function ({argv, Command}) {
  if (await hasStudioSelector(Command, argv)) return
  const mode = getProjectEnvMode(Command.id)

  let projectRoot: ProjectRootResult
  try {
    projectRoot = await findProjectRoot(process.cwd(), (directory) =>
      withProjectEnv(mode, directory, () => getCliConfig(directory).catch(() => null)),
    )
  } catch (error) {
    if (error instanceof Error && error.cause instanceof EnvLoadError) {
      throw new CLIError(error.cause, {exit: exitCodes.RUNTIME_ERROR})
    }
    // Commands that need a project will report project discovery errors.
    return
  }

  injectProjectEnv(mode, Command.id, projectRoot.directory, warn)
}
