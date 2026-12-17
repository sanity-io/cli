import {dirname, relative} from 'node:path'

import {CLIError} from '@oclif/core/errors'
import {exitCodes, tryFindStudioConfigPath} from '@sanity/cli-core'

import {usesResourceDiscovery} from '../../server/resourceBindings.js'
import {type BlueprintStudio, findBlueprintStudio} from '../../util/blueprintStudio.js'
import {hasBlueprintConfig} from '../../util/checkoutBlueprint.js'

export type BlueprintMode = 'blueprints' | 'classic'

export function resolveBlueprintMode(blueprints: boolean | undefined): BlueprintMode {
  return blueprints === true && hasBlueprintConfig() ? 'blueprints' : 'classic'
}

/**
 * Why `sanity dev`, `sanity build` or `sanity preview` runs in the mode it does.
 *
 * @internal
 */
export type StudioBlueprintMode =
  | {blueprint: BlueprintStudio; mode: 'blueprints'; reason: 'declared'}
  | {
      blueprint?: BlueprintStudio
      mode: 'classic'
      reason: 'no-blueprint' | 'not-a-studio' | 'not-declared' | 'opted-out'
    }

/**
 * The mode for `sanity dev`, `sanity build` and `sanity preview`. Unlike other commands, these
 * use Blueprints mode by default for a studio (a project with a `sanity.config.*`) that the
 * nearest blueprint declares with a `defineStudio` whose `root` is `workDir`. Apps, studios the
 * blueprint doesn't declare, and `--no-blueprints` use classic mode, which ignores the blueprint.
 */
export async function resolveStudioBlueprintMode(
  blueprints: boolean | undefined,
  workDir: string,
  warn: (message: string) => void,
): Promise<StudioBlueprintMode> {
  if (!hasBlueprintConfig(workDir)) return {mode: 'classic', reason: 'no-blueprint'}
  if (blueprints === false) return {mode: 'classic', reason: 'opted-out'}

  // A missing, duplicated or v2 config is reported by the command itself
  const studioConfig = await tryFindStudioConfigPath(workDir).catch(() => null)
  if (!studioConfig) return {mode: 'classic', reason: 'not-a-studio'}

  const blueprint = await findBlueprintStudio(workDir, warn)
  if (!blueprint?.studio) return {blueprint, mode: 'classic', reason: 'not-declared'}
  return {blueprint, mode: 'blueprints', reason: 'declared'}
}

/**
 * What to tell a studio that uses discovery in classic mode, for the reason it is in classic mode.
 */
export function getClassicModeFix(mode: StudioBlueprintMode, workDir: string): string {
  if (mode.reason === 'not-declared' && mode.blueprint) {
    const root = relative(dirname(mode.blueprint.blueprintPath), workDir) || '.'
    return `Declare this studio in ${mode.blueprint.blueprintPath} with \`defineStudio({root: '${root}'})\`, then rerun.`
  }
  return 'Rerun without `--no-blueprints`.'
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
