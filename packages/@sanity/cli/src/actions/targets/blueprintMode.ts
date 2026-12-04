import {CLIError} from '@oclif/core/errors'
import {exitCodes} from '@sanity/cli-core'

import {hasBlueprintConfig} from '../../util/checkoutBlueprint.js'

export type BlueprintMode = 'blueprints' | 'classic'

export function resolveBlueprintMode(blueprints: boolean | undefined): BlueprintMode {
  return blueprints === true && hasBlueprintConfig() ? 'blueprints' : 'classic'
}

export function assertDirectResourceWriteAllowed(mode: BlueprintMode): void {
  if (mode === 'blueprints') {
    throw new CLIError(
      'Blueprint mode is active. To change this resource directly, rerun the command with `--without-blueprints`.',
      {exit: exitCodes.USAGE_ERROR},
    )
  }
}
