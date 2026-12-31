import {type CliConfig, type Output} from '@sanity/cli-core'
import {type Plugin} from 'vite'

import {BuildCommand} from '../../commands/build.js'
import {type DeployFlags} from '../deploy/types.js'

export type BuildFlags = {
  [Flag in keyof BuildCommand['flags'] as Exclude<Flag, 'studio'>]: BuildCommand['flags'][Flag]
}

export interface BuildOptions {
  autoUpdatesEnabled: boolean
  cliConfig: CliConfig
  flags: BuildFlags | DeployFlags
  output: Output

  workDir: string

  /** Plugins added to a studio build, eg. the resource bindings plugin for `sanity build`. */
  additionalPlugins?: Plugin[]
  applicationId?: string
  calledFromDeploy?: boolean
  outDir?: string
}
