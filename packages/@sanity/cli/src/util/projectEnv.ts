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

export function loadProjectEnv(mode: string, directory: string): Record<string, string> {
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

function usesProductionEnv(commandId: string): boolean {
  return commandId === 'build' || commandId === 'deploy'
}
