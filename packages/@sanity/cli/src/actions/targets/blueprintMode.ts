import {CLIError} from '@oclif/core/errors'
import {exitCodes} from '@sanity/cli-core'

import {usesResourceDiscovery} from '../../server/resourceBindings.js'
import {hasBlueprintConfig} from '../../util/checkoutBlueprint.js'

export type BlueprintMode = 'blueprints' | 'classic'

export function resolveBlueprintMode(blueprints: boolean | undefined): BlueprintMode {
  return blueprints === true && hasBlueprintConfig() ? 'blueprints' : 'classic'
}

/**
 * The mode for `sanity dev`, `sanity build` and `sanity preview`. Unlike other commands, these
 * use Blueprints mode by default whenever a blueprint or Stack link is found above `workDir`;
 * `--no-blueprints` switches back to classic mode, which ignores the blueprint.
 */
export function resolveStudioBlueprintMode(
  blueprints: boolean | undefined,
  workDir: string,
): BlueprintMode {
  return blueprints !== false && hasBlueprintConfig(workDir) ? 'blueprints' : 'classic'
}

/**
 * Fails early when a project inside a Blueprint imports `@sanity/blueprints/discovery` in its
 * `sanity.config.*` in classic mode, where nothing provides the resource bindings. Projects
 * outside a Blueprint aren't checked.
 *
 * @param fix - What to do instead, shown after the explanation
 */
export async function assertNoResourceDiscoveryInClassicMode(
  workDir: string,
  fix: string,
): Promise<void> {
  if (!hasBlueprintConfig(workDir) || !(await usesResourceDiscovery(workDir))) return
  throw new CLIError(
    `This project uses \`@sanity/blueprints/discovery\`, which only works with its Blueprint. ${fix}`,
    {exit: exitCodes.USAGE_ERROR},
  )
}

export function assertDirectResourceWriteAllowed(mode: BlueprintMode): void {
  if (mode === 'blueprints') {
    throw new CLIError(
      'Blueprints mode is active. To change this resource directly, rerun the command with `--no-blueprints`.',
      {exit: exitCodes.USAGE_ERROR},
    )
  }
}
