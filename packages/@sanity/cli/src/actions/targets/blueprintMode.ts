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
  | {blueprintPath: string; mode: 'classic'; reason: 'blueprint-unreadable' | 'not-declared'}
  | {
      mode: 'classic'
      reason: 'no-blueprint' | 'no-blueprint-file' | 'not-a-studio' | 'opted-out'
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

  const lookup = await findBlueprintStudio(workDir, warn)
  switch (lookup.status) {
    case 'loaded': {
      const {blueprintPath, studio} = lookup
      return studio
        ? {blueprint: {blueprintPath, studio}, mode: 'blueprints', reason: 'declared'}
        : {blueprintPath, mode: 'classic', reason: 'not-declared'}
    }
    case 'missing': {
      return {mode: 'classic', reason: 'no-blueprint-file'}
    }
    case 'unreadable': {
      return {blueprintPath: lookup.blueprintPath, mode: 'classic', reason: 'blueprint-unreadable'}
    }
    default: {
      const unhandled: never = lookup
      throw new Error(`Unknown blueprint lookup: ${JSON.stringify(unhandled)}`)
    }
  }
}

/**
 * What to tell a studio that uses discovery in classic mode, for the reason it is in classic mode.
 */
export function getClassicModeFix(mode: StudioBlueprintMode, workDir: string): string {
  switch (mode.reason) {
    case 'blueprint-unreadable': {
      return `Fix ${mode.blueprintPath} so it loads (see the warning above), then rerun.`
    }
    // Not reachable from the classic-mode check: these projects aren't inside a Blueprint or
    // have no sanity.config, so they are never checked for discovery
    case 'declared':
    case 'no-blueprint':
    case 'not-a-studio': {
      return 'Declare this studio in its blueprint with `defineStudio`, then rerun.'
    }
    case 'no-blueprint-file': {
      return 'Add a blueprint file that declares this studio with a `defineStudio` whose `root` is this folder, then rerun.'
    }
    case 'not-declared': {
      const root = relative(dirname(mode.blueprintPath), workDir) || '.'
      return `Declare this studio in ${mode.blueprintPath} with \`defineStudio({root: '${root}'})\`, then rerun.`
    }
    case 'opted-out': {
      return 'Rerun without `--no-blueprints`.'
    }
    default: {
      const unhandled: never = mode
      throw new Error(`Unknown studio mode: ${JSON.stringify(unhandled)}`)
    }
  }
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
