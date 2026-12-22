import {styleText} from 'node:util'

import {type Hook} from '@oclif/core'
import {CLIError} from '@oclif/core/errors'
import {warn} from '@oclif/core/ux'
import {
  debug,
  exitCodes,
  findProjectRoot,
  getCliConfig,
  type ProjectRootResult,
} from '@sanity/cli-core'
import {getSanityEnv} from '@sanity/cli-core/util'
import {loadEnv} from 'vite'

class EnvLoadError extends Error {}

export const injectEnvVariables: Hook.Prerun = async function ({Command}) {
  // Use `production` for `sanity build` / `sanity deploy`,
  // but default to `development` for everything else unless `SANITY_ACTIVE_ENV` is set
  const isProdCmd = Command.id === 'build' || Command.id === 'deploy'
  const defaultMode =
    isProdCmd || process.env.NODE_ENV === 'production' ? 'production' : 'development'
  const mode = process.env.SANITY_ACTIVE_ENV || defaultMode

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

  if (mode === 'production' && !isProdCmd) {
    warn(styleText('yellow', `Running in ${getSanityEnv()} environment mode\n`))
  }

  debug('Loading environment files using %s mode', mode)

  try {
    Object.assign(process.env, loadProjectEnv(mode, projectRoot.directory))
  } catch (error) {
    if (!(error instanceof EnvLoadError)) throw error
    throw new CLIError(error, {exit: exitCodes.RUNTIME_ERROR})
  }
}

function loadProjectEnv(mode: string, directory: string): Record<string, string> {
  try {
    // The empty prefix loads all variables for CLI config evaluation.
    // Vite's envPrefix controls which variables reach the client bundle.
    return loadEnv(mode, directory, '')
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new EnvLoadError(`Failed to load environment files in ${directory}: ${message}`, {
      cause: error,
    })
  }
}
