import {styleText} from 'node:util'

import {CLIError} from '@oclif/core/errors'
import {debug, exitCodes} from '@sanity/cli-core'
import {getSanityEnv} from '@sanity/cli-core/util'
import {loadEnv} from 'vite'

export class EnvLoadError extends Error {}

export function getProjectEnvMode(commandId: string): string {
  const defaultMode =
    usesProductionEnv(commandId) || process.env.NODE_ENV === 'production'
      ? 'production'
      : 'development'
  return process.env.SANITY_ACTIVE_ENV || defaultMode
}

export function injectProjectEnv(
  mode: string,
  commandId: string,
  directory: string,
  warn: (message: string) => void,
): void {
  if (mode === 'production' && !usesProductionEnv(commandId)) {
    warn(styleText('yellow', `Running in ${getSanityEnv()} environment mode\n`))
  }

  debug('Loading environment files using %s mode', mode)
  try {
    Object.assign(process.env, loadProjectEnv(mode, directory))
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

export async function withProjectEnv<T>(
  mode: string,
  directory: string,
  run: () => T,
): Promise<Awaited<T>> {
  const previousEnv = {...process.env}
  let candidateEnv: Record<string, string> = {}
  try {
    candidateEnv = loadProjectEnv(mode, directory)
    Object.assign(process.env, candidateEnv)
    return await run()
  } finally {
    // Vite can set these directly before it returns the environment.
    const keys = [...Object.keys(candidateEnv), 'VITE_USER_NODE_ENV', 'BROWSER', 'BROWSER_ARGS']
    for (const key of keys) {
      if (previousEnv[key] === undefined) {
        delete process.env[key]
      } else {
        process.env[key] = previousEnv[key]
      }
    }
  }
}

function usesProductionEnv(commandId: string): boolean {
  return commandId === 'build' || commandId === 'deploy'
}
