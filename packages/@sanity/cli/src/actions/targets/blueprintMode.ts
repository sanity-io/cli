import {dirname, relative} from 'node:path'

import {CLIError} from '@oclif/core/errors'
import {type BlueprintStudioResource} from '@sanity/blueprints'
import {
  type CliConfig,
  exitCodes,
  isNotFoundError,
  ProjectRootNotFoundError,
  tryFindStudioConfigPath,
} from '@sanity/cli-core'
import {getCliExecutionContext} from '@sanity/cli-core/executionContext'

import {usesResourceDiscovery} from '../../server/resourceBindings.js'
import {getBlueprintStudioCliConfig} from '../../util/blueprintCliConfig.js'
import {findBlueprintStudio} from '../../util/blueprintStudio.js'
import {
  findCheckoutBlueprintFile,
  hasBlueprintConfig,
  hasBlueprintConfigOutsideProject,
} from '../../util/checkoutBlueprint.js'

export type BlueprintMode = 'blueprints' | 'classic'

export function isBlueprintModeAvailable(): boolean {
  return Boolean(getCliExecutionContext()) || hasBlueprintConfig()
}

export function resolveBlueprintMode(blueprints?: boolean): BlueprintMode {
  if (!blueprints) return 'classic'
  if (isBlueprintModeAvailable()) return 'blueprints'

  throw new CLIError(
    'No Blueprint found. Run this command from a Blueprint directory or use `--no-blueprints` for Classic mode.',
    {exit: exitCodes.USAGE_ERROR},
  )
}

export async function getStudioCommandWorkDir(command: {
  getProjectRoot(): Promise<{directory: string}>
}): Promise<string> {
  try {
    return (await command.getProjectRoot()).directory
  } catch (error) {
    if (!(error instanceof ProjectRootNotFoundError) || !findCheckoutBlueprintFile()) throw error
    throw new ProjectRootNotFoundError(
      'No Sanity Studio or app configuration found in this Blueprint directory. Run the command from the Studio directory containing `sanity.config.*` or the app directory containing `sanity.cli.*`.',
      {cause: error},
    )
  }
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
 * Classic mode for a Studio whose Blueprint cannot provide resource bindings.
 *
 * @internal
 */
export type StudioClassicModeInBlueprint =
  | {blueprintPath: string; error: string; mode: 'classic'; reason: 'blueprint-unreadable'}
  | {blueprintPath: string; mode: 'classic'; reason: 'not-declared'}
  | {mode: 'classic'; reason: 'blueprint-outside-project' | 'no-blueprint-file' | 'opted-out'}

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
  envMode?: string,
): Promise<StudioBlueprintMode> {
  const hasLocalBlueprint = hasBlueprintConfig(workDir)
  const hasParentBlueprint = !hasLocalBlueprint && hasBlueprintConfigOutsideProject(workDir)
  if (!hasLocalBlueprint && !hasParentBlueprint) return {mode: 'classic', reason: 'no-blueprint'}
  if (hasLocalBlueprint && blueprints === false) return {mode: 'classic', reason: 'opted-out'}

  // A missing, duplicated or v2 config is reported by the command itself
  const studioConfig = configPath ?? (await tryFindStudioConfigPath(workDir).catch(() => null))
  if (!studioConfig) return {mode: 'classic', reason: 'not-a-studio'}
  if (hasParentBlueprint) return {mode: 'classic', reason: 'blueprint-outside-project'}

  const lookup = await findBlueprintStudio(workDir, undefined, envMode)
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

/** Explains how a Studio can use its Blueprint when it runs in Classic mode. */
export function getClassicModeFix(mode: StudioClassicModeInBlueprint, workDir: string): string {
  switch (mode.reason) {
    case 'blueprint-outside-project': {
      return 'Include the Git checkout to use Blueprints mode.'
    }
    case 'blueprint-unreadable': {
      return `Fix ${mode.blueprintPath} so it loads, then rerun. Loading it failed: ${mode.error}`
    }
    case 'no-blueprint-file': {
      return 'Add a Blueprint file that declares this Studio with `defineStudio` and sets its `root` to this directory, then rerun.'
    }
    case 'not-declared': {
      const root = relative(dirname(mode.blueprintPath), workDir) || '.'
      return `Declare this Studio in ${mode.blueprintPath} with \`defineStudio({root: '${root}'})\`, then rerun.`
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
  envMode?: string
  loadCliConfig: () => Promise<CliConfig>
  warn: (message: string) => void
  workDir: string
}): Promise<{
  blueprintDirectory?: string
  cliConfig: CliConfig
  mode: BlueprintMode
  studio?: BlueprintStudioResource
}> {
  const {blueprints, envMode, loadCliConfig, warn, workDir} = options
  const studioMode = await resolveStudioBlueprintMode(blueprints, workDir, undefined, envMode)

  switch (studioMode.reason) {
    case 'blueprint-outside-project': {
      const fix = getClassicModeFix(studioMode, workDir)
      await assertNoResourceDiscoveryInClassicMode(workDir, fix)
      if (blueprints !== false)
        warn(`Running in Classic mode. A parent Blueprint is outside this project. ${fix}`)
      return {cliConfig: await loadClassicCliConfig(loadCliConfig, fix), mode: 'classic'}
    }
    case 'blueprint-unreadable':
    case 'no-blueprint-file':
    case 'not-declared': {
      const fix = getClassicModeFix(studioMode, workDir)
      if (blueprints === true)
        warn(`Blueprints mode isn't available, so Classic mode is used. ${fix}`)
      await assertNoResourceDiscoveryInClassicMode(workDir, fix)
      return {cliConfig: await loadClassicCliConfig(loadCliConfig, fix), mode: 'classic'}
    }
    case 'declared': {
      const {blueprintPath, studio} = studioMode
      const cliConfig = await getBlueprintStudioCliConfig({loadCliConfig, studio, warn})
      return {blueprintDirectory: dirname(blueprintPath), cliConfig, mode: 'blueprints', studio}
    }
    case 'no-blueprint': {
      if (blueprints === true) {
        warn(
          'Running in Classic mode. Blueprints mode requires a Blueprint in the Studio project or its enclosing Git checkout.',
        )
      }
      return {cliConfig: await loadCliConfig(), mode: 'classic'}
    }
    case 'not-a-studio': {
      if (blueprints === true) {
        warn(
          'Blueprint mode for this command requires a Studio with a `sanity.config.*` file. Continuing in Classic mode.',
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
 * `sanity.config.*` in Classic mode, where nothing provides the resource bindings. This also
 * checks projects whose parent Blueprint is outside their local project boundary.
 *
 * @param fix - What to do instead, shown after the explanation
 */
export async function assertNoResourceDiscoveryInClassicMode(
  workDir: string,
  fix: string,
  configPath?: string,
): Promise<void> {
  if (!hasBlueprintConfig(workDir) && !hasBlueprintConfigOutsideProject(workDir)) return
  if (!(await usesResourceDiscovery(workDir, configPath))) return
  throw new CLIError(
    `This project uses \`@sanity/blueprints/discovery\`, which only works with its Blueprint. ${fix}`,
    {exit: exitCodes.USAGE_ERROR},
  )
}

export function assertDirectResourceWriteAllowed(
  mode: BlueprintMode,
  options: {blueprintResource?: string; operation?: string} = {},
): void {
  if (mode === 'classic') return

  const {blueprintResource, operation = 'change this resource'} = options
  const guidance = blueprintResource
    ? `Update ${blueprintResource} in your Blueprint and review the change with \`sanity blueprints plan\` before deploying.`
    : 'This operation uses Classic mode.'
  throw new CLIError(
    `Blueprints mode is active. ${guidance} To ${operation} directly, rerun with \`--no-blueprints\`.`,
    {exit: exitCodes.USAGE_ERROR},
  )
}
