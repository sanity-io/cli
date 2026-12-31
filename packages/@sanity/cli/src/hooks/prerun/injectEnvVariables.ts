import {type Hook} from '@oclif/core'
import {CLIError} from '@oclif/core/errors'
import {warn} from '@oclif/core/ux'
import {exitCodes, findProjectRoot, getCliConfig, type ProjectRootResult} from '@sanity/cli-core'

import {
  EnvLoadError,
  getProjectEnvMode,
  injectProjectEnv,
  loadProjectEnv,
} from '../../util/projectEnv.js'
import {hasStudioSelector} from './hasStudioSelector.js'

export const injectEnvVariables: Hook.Prerun = async function ({argv, Command}) {
  if (await hasStudioSelector(Command, argv)) return
  const mode = getProjectEnvMode(Command.id)

  let projectRoot: ProjectRootResult
  try {
    projectRoot = await findProjectRoot(process.cwd(), async (directory) => {
      const previousEnv = {...process.env}
      let candidateEnv: Record<string, string> = {}
      try {
        candidateEnv = loadProjectEnv(mode, directory)
        Object.assign(process.env, candidateEnv)
        return await getCliConfig(directory).catch(() => null)
      } finally {
        // Vite sets these keys directly, including before loadEnv can fail.
        const keys = [...Object.keys(candidateEnv), 'VITE_USER_NODE_ENV', 'BROWSER', 'BROWSER_ARGS']
        for (const key of keys) {
          if (previousEnv[key] === undefined) {
            delete process.env[key]
          } else {
            process.env[key] = previousEnv[key]
          }
        }
      }
    })
  } catch (error) {
    if (error instanceof Error && error.cause instanceof EnvLoadError) {
      throw new CLIError(error.cause, {exit: exitCodes.RUNTIME_ERROR})
    }
    // Commands that need a project will report project discovery errors.
    return
  }

  injectProjectEnv(mode, Command.id, projectRoot.directory, warn)
}
