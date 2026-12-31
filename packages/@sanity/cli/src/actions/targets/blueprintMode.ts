import {dirname, relative} from 'node:path'

import {CLIError} from '@oclif/core/errors'
import {type BlueprintStudioResource} from '@sanity/blueprints'
import {type CliConfig, exitCodes, isNotFoundError, tryFindStudioConfigPath} from '@sanity/cli-core'
import {getCliExecutionContext} from '@sanity/cli-core/executionContext'

import {usesResourceDiscovery} from '../../server/resourceBindings.js'
import {getBlueprintStudioCliConfig} from '../../util/blueprintCliConfig.js'
import {findBlueprintStudio} from '../../util/blueprintStudio.js'
import {hasBlueprintConfig, hasBlueprintConfigOutsideProject} from '../../util/checkoutBlueprint.js'

export type BlueprintMode = 'blueprints' | 'classic'

const defaultBlueprintMode: BlueprintMode = 'classic'

export function resolveBlueprintMode(blueprints?: boolean): BlueprintMode {
  if (blueprints === false) return 'classic'
  if (blueprints === undefined) return defaultBlueprintMode

  return getCliExecutionContext() || hasBlueprintConfig() ? 'blueprints' : 'classic'
}

/**
 * Why `sanity dev`, `sanity build` or `sanity preview` runs in the mode it does.
 *
 * @internal
 */
export type StudioBlueprintMode =
  | StudioClassicModeInBlueprint
  | {blueprintPath: string; mode: 'blueprints'; reason: 'declared'; studio: BlueprintStudioResource}
  | {mode: 'classic'; reason: 'no-blueprint' | 'not-a-studio'}

/**
 * Classic mode for a studio inside a Blueprint, where a discovery import has nothing to resolve it.
 *
 * @internal
 */
export type StudioClassicModeInBlueprint =
  | {blueprintPath: string; error: string; mode: 'classic'; reason: 'blueprint-unreadable'}
  | {blueprintPath: string; mode: 'classic'; reason: 'not-declared'}
  | {mode: 'classic'; reason: 'no-blueprint-file' | 'opted-out'}

/**
 * The mode for `sanity dev`, `sanity build` and `sanity preview`. Unlike other commands, these
 * use Blueprints mode by default for a studio (a project with a `sanity.config.*`) that the
 * nearest blueprint declares with a `defineStudio` whose `root` is `workDir`. Apps, studios the
 * blueprint doesn't declare, and `--no-blueprints` use classic mode, which ignores the blueprint.
 */
export async function resolveStudioBlueprintMode(
  blueprints: boolean | undefined,
  workDir: string,
  configPath?: string,
): Promise<StudioBlueprintMode> {
  if (!hasBlueprintConfig(workDir)) return {mode: 'classic', reason: 'no-blueprint'}
  if (blueprints === false) return {mode: 'classic', reason: 'opted-out'}

  // A missing, duplicated or v2 config is reported by the command itself
  const studioConfig = configPath ?? (await tryFindStudioConfigPath(workDir).catch(() => null))
  if (!studioConfig) return {mode: 'classic', reason: 'not-a-studio'}

  const lookup = await findBlueprintStudio(workDir)
  switch (lookup.status) {
    case 'loaded': {
      const {blueprintPath, studio} = lookup
      return studio
        ? {blueprintPath, mode: 'blueprints', reason: 'declared', studio}
        : {blueprintPath, mode: 'classic', reason: 'not-declared'}
    }
    case 'missing': {
      return {mode: 'classic', reason: 'no-blueprint-file'}
    }
    case 'unreadable': {
      const {blueprintPath, error} = lookup
      return {blueprintPath, error, mode: 'classic', reason: 'blueprint-unreadable'}
    }
    default: {
      const unhandled: never = lookup
      throw new Error(`Unknown blueprint lookup: ${JSON.stringify(unhandled)}`)
    }
  }
}

/**
 * What to tell a studio inside a Blueprint that runs in classic mode, for the reason it does.
 */
export function getClassicModeFix(mode: StudioClassicModeInBlueprint, workDir: string): string {
  switch (mode.reason) {
    case 'blueprint-unreadable': {
      return `Fix ${mode.blueprintPath} so it loads, then rerun. Loading it failed: ${mode.error}`
    }
    case 'no-blueprint-file': {
      return 'Add a blueprint file that declares this studio with a `defineStudio` whose `root` is this folder, then rerun.'
    }
    case 'not-declared': {
      const root = relative(dirname(mode.blueprintPath), workDir) || '.'
      return `Declare this studio in ${mode.blueprintPath} with \`defineStudio({root: '${root}'})\`, then rerun.`
    }
    case 'opted-out': {
      return 'Rerun without `--no-blueprints`. If `SANITY_CLI_BLUEPRINTS_ENABLED` is false, unset it.'
    }
    default: {
      const unhandled: never = mode
      throw new Error(`Unknown studio mode: ${JSON.stringify(unhandled)}`)
    }
  }
}

/**
 * Resolves the mode and CLI config for `sanity dev`, `sanity build` and `sanity preview`.
 *
 * In Blueprints mode a missing `sanity.cli.*` is fine, the studio's `defineStudio` settings
 * apply (see `getBlueprintStudioCliConfig`), and the declared `studio` is returned for the
 * settings that are command flags, like `minify`. In classic mode it is still required, and a
 * studio inside a Blueprint that imports discovery fails early with what to do instead. Why the
 * studio isn't in Blueprints mode is reported when discovery is used, `sanity.cli.*` is
 * missing, a parent Blueprint is outside the project, or `--blueprints` asked for it.
 *
 * @internal
 */
export async function resolveStudioCommandConfig(options: {
  blueprints: boolean | undefined
  loadCliConfig: () => Promise<CliConfig>
  warn: (message: string) => void
  workDir: string
}): Promise<{cliConfig: CliConfig; mode: BlueprintMode; studio?: BlueprintStudioResource}> {
  const {blueprints, loadCliConfig, warn, workDir} = options
  const studioMode = await resolveStudioBlueprintMode(blueprints, workDir)

  switch (studioMode.reason) {
    case 'blueprint-unreadable':
    case 'no-blueprint-file':
    case 'not-declared': {
      const fix = getClassicModeFix(studioMode, workDir)
      if (blueprints === true)
        warn(`Blueprints mode isn't available, so classic mode is used. ${fix}`)
      await assertNoResourceDiscoveryInClassicMode(workDir, fix)
      return {cliConfig: await loadClassicCliConfig(loadCliConfig, fix), mode: 'classic'}
    }
    case 'declared': {
      const {studio} = studioMode
      const cliConfig = await getBlueprintStudioCliConfig({loadCliConfig, studio, warn})
      return {cliConfig, mode: 'blueprints', studio}
    }
    case 'no-blueprint': {
      if (blueprints !== false && hasBlueprintConfigOutsideProject(workDir)) {
        warn(
          'Running in Classic mode. A parent Blueprint is outside this project. Include the Git checkout to use it.',
        )
      } else if (blueprints === true) {
        warn(
          'Running in Classic mode. Blueprints mode requires a Blueprint in the Studio project or its enclosing Git checkout.',
        )
      }
      return {cliConfig: await loadCliConfig(), mode: 'classic'}
    }
    case 'not-a-studio': {
      if (blueprints === true) {
        warn(
          'Blueprints mode only applies to studios (a project with a `sanity.config.*`), so classic mode is used.',
        )
      }
      return {cliConfig: await loadCliConfig(), mode: 'classic'}
    }
    case 'opted-out': {
      await assertNoResourceDiscoveryInClassicMode(workDir, getClassicModeFix(studioMode, workDir))
      return {cliConfig: await loadCliConfig(), mode: 'classic'}
    }
    default: {
      const unhandled: never = studioMode
      throw new Error(`Unknown studio mode: ${JSON.stringify(unhandled)}`)
    }
  }
}

async function loadClassicCliConfig(
  loadCliConfig: () => Promise<CliConfig>,
  fix: string,
): Promise<CliConfig> {
  try {
    return await loadCliConfig()
  } catch (error) {
    if (!isNotFoundError(error)) throw error
    throw new CLIError(
      `${error.message}\nClassic mode needs a \`sanity.cli.*\`. To use the Blueprint instead: ${fix}`,
      {exit: exitCodes.USAGE_ERROR},
    )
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
  configPath?: string,
): Promise<void> {
  if (!hasBlueprintConfig(workDir) || !(await usesResourceDiscovery(workDir, configPath))) return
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
