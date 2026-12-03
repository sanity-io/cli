import {CLIError} from '@oclif/core/errors'
import {exitCodes} from '@sanity/cli-core'

export type BlueprintMode = 'blueprints' | 'classic'

export function resolveBlueprintMode({
  isBlueprintDirectory,
  'with-blueprints': withBlueprints,
  'without-blueprints': withoutBlueprints,
}: {
  isBlueprintDirectory: boolean
  'with-blueprints'?: boolean
  'without-blueprints'?: boolean
}): BlueprintMode {
  if (withoutBlueprints) return 'classic'
  return withBlueprints || isBlueprintDirectory ? 'blueprints' : 'classic'
}

export function assertDirectResourceWriteAllowed(mode: BlueprintMode): void {
  if (mode === 'blueprints') {
    throw new CLIError(
      'Blueprint mode is active. To change this resource directly, rerun the command with `--without-blueprints`.',
      {exit: exitCodes.USAGE_ERROR},
    )
  }
}
