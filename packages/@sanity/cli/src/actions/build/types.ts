import {type CliConfig, type Output} from '@sanity/cli-core'

import {BuildCommand} from '../../commands/build.js'
import {type DeployFlags} from '../deploy/types.js'

export type BuildFlags = BuildCommand['flags']

export interface BuildOptions {
  autoUpdatesEnabled: boolean
  cliConfig: CliConfig
  flags: BuildFlags | DeployFlags
  output: Output

  workDir: string

  applicationId?: string
  calledFromDeploy?: boolean
  /** The organization the studio is deployed to, reported with the export usage telemetry. */
  organizationId?: string
  outDir?: string
}
