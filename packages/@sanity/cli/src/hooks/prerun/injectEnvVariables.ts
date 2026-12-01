import {existsSync} from 'node:fs'
import {realpath} from 'node:fs/promises'
import {dirname, join} from 'node:path'
import {styleText} from 'node:util'

import {type Hook} from '@oclif/core'
import {warn} from '@oclif/core/ux'
import {debug, findProjectRoot, type ProjectRootResult} from '@sanity/cli-core'
import {getSanityEnv} from '@sanity/cli-core/util'
import {loadEnv} from 'vite'

export const injectEnvVariables: Hook.Prerun = async function ({Command}) {
  const cwd = process.cwd()
  let workDir: ProjectRootResult | undefined
  try {
    workDir = await findProjectRoot(cwd)
  } catch {
    // Accept not finding a project root
  }

  if (!workDir) {
    return
  }

  // Use `production` for `sanity build` / `sanity deploy`,
  // but default to `development` for everything else unless `SANITY_ACTIVE_ENV` is set
  const isProdCmd = ['build', 'deploy'].includes(Command.id)
  let mode = process.env.SANITY_ACTIVE_ENV
  if (!mode && (isProdCmd || process.env.NODE_ENV === 'production')) {
    mode = 'production'
  } else if (!mode) {
    mode = 'development'
  }

  if (mode === 'production' && !isProdCmd) {
    warn(styleText('yellow', `Running in ${getSanityEnv()} environment mode\n`))
  }

  debug('Loading environment files using %s mode', mode)

  // Empty prefix loads all variables from .env files, not just SANITY_STUDIO_/SANITY_APP_ prefixed ones.
  // Client bundle exposure is separately controlled by Vite's envPrefix in getViteConfig.ts.
  const studioEnv = loadEnv(mode, workDir.directory, '')
  if (
    (studioEnv.SANITY_CLI_PROJECT_ID !== undefined || studioEnv.SANITY_CLI_DATASET !== undefined) &&
    !(await isWithinCheckout(cwd, workDir.directory))
  ) {
    // Existing shell overrides are already in process.env.
    delete studioEnv.SANITY_CLI_PROJECT_ID
    delete studioEnv.SANITY_CLI_DATASET
  }
  Object.assign(process.env, studioEnv)
}

async function isWithinCheckout(cwd: string, envDirectory: string): Promise<boolean> {
  const [start, source] = await Promise.all([realpath(cwd), realpath(envDirectory)]).catch(() => [])
  if (!start || !source) return false

  let directory = start
  while (directory !== source) {
    const parent = dirname(directory)
    if (parent === directory || existsSync(join(directory, '.git'))) return false
    directory = parent
  }
  return true
}
