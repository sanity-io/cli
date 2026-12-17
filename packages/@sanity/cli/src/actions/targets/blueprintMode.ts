import {CLIError} from '@oclif/core/errors'
import {exitCodes} from '@sanity/cli-core'
import {getCliExecutionContext} from '@sanity/cli-core/executionContext'

import {hasBlueprintConfig} from '../../util/checkoutBlueprint.js'

export type BlueprintMode = 'blueprints' | 'classic'

const defaultBlueprintMode: BlueprintMode = 'classic'

export function resolveBlueprintMode(blueprints?: boolean): BlueprintMode {
  if (blueprints === false) return 'classic'
  if (blueprints === undefined) return defaultBlueprintMode

  return getCliExecutionContext() || hasBlueprintConfig() ? 'blueprints' : 'classic'
}

export function assertDirectResourceWriteAllowed(mode: BlueprintMode): void {
  if (mode === 'blueprints') {
    throw new CLIError(
      'Blueprints mode is active. To change this resource directly, rerun the command with `--no-blueprints`.',
      {exit: exitCodes.USAGE_ERROR},
    )
  }
}
