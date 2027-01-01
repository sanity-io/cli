import {type CliConfig, type Output} from '@sanity/cli-core'
import {type DevSummary} from '@sanity/workbench-cli/dev'
import {type ViteDevServer} from 'vite'

import {type DevCommand} from '../../commands/dev.js'
import {type CheckoutStack} from '../../util/checkoutBlueprint.js'
import {type BlueprintMode} from '../targets/blueprintMode.js'

export type DevFlags = {
  [Flag in keyof DevCommand['flags'] as Exclude<Flag, 'studio'>]: DevCommand['flags'][Flag]
}

export interface DevActionOptions {
  cliConfig: CliConfig
  flags: DevFlags
  isApp: boolean
  output: Output
  workDir: string

  blueprintDirectory?: string
  /** Blueprints mode resolves the resource bindings; classic mode ignores the blueprint. Defaults to classic. */
  blueprintMode?: BlueprintMode

  /**
   * Port the app/studio dev server should bind. `devAction` sets it when a
   * running workbench has claimed the configured port; otherwise it stays
   * absent and the server resolves its port from flags/env/config.
   */
  httpPort?: number

  /** Workbench is restarting this server after a view or web worker change; skip one-time startup checks and notices. */
  isRestarting?: boolean
  onStackResolved?: (stack: CheckoutStack) => void

  /** Skip startup output; the workbench prints its own summary instead. */
  quiet?: boolean
}

/**
 * Result of starting an app/studio dev server. Discriminated on `started` so
 * callers handle the didn't-start case explicitly instead of null-checking
 * optional fields. A server that fails to *boot* still throws — the
 * not-started arm is reserved for expected early exits the server has
 * already reported to the user.
 */
export type StartDevServerResult =
  | {close: () => Promise<void>; server: ViteDevServer; started: true; summary: DevSummary}
  | {reason: 'missing-organization-id'; started: false}
