import {styleText} from 'node:util'

import {type Hook} from '@oclif/core'
import {warn} from '@oclif/core/ux'
import {debug, findProjectRoot, getCliConfig, type ProjectRootResult} from '@sanity/cli-core'
import {getSanityEnv} from '@sanity/cli-core/util'
import {loadEnv} from 'vite'

import {
  isBuildCommand,
  resolveBuildProjectRoot,
} from '../../actions/build/resolveBuildProjectRoot.js'

export const injectEnvVariables: Hook.Prerun = async function ({Command}) {
  let workDir: ProjectRootResult | undefined
  try {
    workDir = await findProjectRoot(process.cwd())
  } catch {
    // Accept not finding a project root
  }

  if (!workDir) {
    return
  }

  // Use `production` for `sanity build` / `sanity deploy`,
  // but default to `development` for everything else unless `SANITY_ACTIVE_ENV` is set
  const isProdCmd = isBuildCommand(Command.id)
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

  const envMode = mode
  if (isProdCmd) {
    try {
      workDir = await resolveBuildProjectRoot(workDir, async (directory) => {
        const previousEnv = {...process.env}
        const candidateEnv = loadEnv(envMode, directory, '')
        Object.assign(process.env, candidateEnv)
        try {
          return await getCliConfig(directory)
        } finally {
          // Vite writes its special environment variables to process.env as well.
          for (const key of Object.keys(candidateEnv)) {
            if (previousEnv[key] === undefined) delete process.env[key]
          }
        }
      })
    } catch {
      // The command will report configuration errors.
      return
    }
  }

  // Empty prefix loads all variables from .env files, not just SANITY_STUDIO_/SANITY_APP_ prefixed ones.
  // Client bundle exposure is separately controlled by Vite's envPrefix in getViteConfig.ts.
  const studioEnv = loadEnv(mode, workDir.directory, '')
  Object.assign(process.env, studioEnv)
}
