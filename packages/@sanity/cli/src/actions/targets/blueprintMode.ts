import {dirname, relative, sep} from 'node:path'

import {CLIError} from '@oclif/core/errors'
import {type BlueprintStudioResource} from '@sanity/blueprints'
import {
  type CliConfig,
  exitCodes,
  getCliConfig,
  isNotFoundError,
  ProjectRootNotFoundError,
  tryFindStudioConfigPath,
} from '@sanity/cli-core'
import {getCliExecutionContext} from '@sanity/cli-core/executionContext'

import {usesResourceDiscovery} from '../../server/resourceBindings.js'
import {getAppId} from '../../util/appId.js'
import {getBlueprintStudioCliConfig} from '../../util/blueprintCliConfig.js'
import {findBlueprintStudio} from '../../util/blueprintStudio.js'
import {findCheckoutBlueprintFile, hasBlueprintConfig} from '../../util/checkoutBlueprint.js'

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
  envMode?: string,
): Promise<StudioBlueprintMode> {
  if (!hasBlueprintConfig(workDir)) return {mode: 'classic', reason: 'no-blueprint'}
  if (blueprints === false) return {mode: 'classic', reason: 'opted-out'}

  // A missing, duplicated or v2 config is reported by the command itself
  const studioConfig = configPath ?? (await tryFindStudioConfigPath(workDir).catch(() => null))
  if (!studioConfig) return {mode: 'classic', reason: 'not-a-studio'}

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

async function getStudioAttachmentGuidance(
  loadCliConfig: () => Promise<CliConfig>,
): Promise<string> {
  const cliConfig = await loadCliConfig().catch(() => null)
  const appId = cliConfig && getAppId(cliConfig)
  const findAppId = appId
    ? ''
    : 'In Sanity Manage, open the Studio menu under Studios and select Copy App ID. '

  return (
    `If this Studio is already deployed to Sanity hosting, keep its current \`slug\` and attach it to the Stack with \`lifecycle: {ownershipAction: {type: "attach", id: ${JSON.stringify(appId ?? '<app-id>')}, projectId: "<project-id>"}}\`.\n` +
    'In an organization-scoped Blueprint, use the same project ID in `project`.\n' +
    `${findAppId}From the Blueprint directory, run \`sanity blueprints plan\` to verify the attachment before deploying.`
  )
}

/**
 * What to tell a studio inside a Blueprint that runs in classic mode, for the reason it does.
 */
export async function getClassicModeFix(
  mode: StudioClassicModeInBlueprint,
  workDir: string,
  loadCliConfig = () => getCliConfig(workDir),
): Promise<string> {
  switch (mode.reason) {
    case 'blueprint-unreadable': {
      return `Fix ${mode.blueprintPath} so it loads, then rerun. Loading it failed: ${mode.error}`
    }
    case 'no-blueprint-file': {
      return `Restore or add a Blueprint file in the linked directory. Declare this Studio with \`defineStudio\` and set its \`root\` relative to the Blueprint file.\n${await getStudioAttachmentGuidance(loadCliConfig)}`
    }
    case 'not-declared': {
      const root = relative(dirname(mode.blueprintPath), workDir).replaceAll(sep, '/') || '.'
      return `Declare this Studio in ${mode.blueprintPath} with \`defineStudio\` and set its \`root\` to ${JSON.stringify(root)}.\n${await getStudioAttachmentGuidance(loadCliConfig)}`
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
 * studio isn't in Blueprints mode is only reported when it matters: discovery is used,
 * `sanity.cli.*` is missing, or `--blueprints` asked for Blueprints mode.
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
    case 'blueprint-unreadable':
    case 'no-blueprint-file':
    case 'not-declared': {
      let cliConfig: Promise<CliConfig> | undefined
      const loadConfig = () => (cliConfig ??= loadCliConfig())
      const getFix = () => getClassicModeFix(studioMode, workDir, loadConfig)
      if (blueprints === true)
        warn(`Blueprints mode isn't available, so Classic mode is used. ${await getFix()}`)
      await assertNoResourceDiscoveryInClassicMode(workDir, getFix)
      return {cliConfig: await loadClassicCliConfig(loadConfig, getFix), mode: 'classic'}
    }
    case 'declared': {
      const {blueprintPath, studio} = studioMode
      const cliConfig = await getBlueprintStudioCliConfig({loadCliConfig, studio, warn})
      return {blueprintDirectory: dirname(blueprintPath), cliConfig, mode: 'blueprints', studio}
    }
    case 'no-blueprint': {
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
      await assertNoResourceDiscoveryInClassicMode(workDir, () =>
        getClassicModeFix(studioMode, workDir),
      )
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
  getFix: () => Promise<string>,
): Promise<CliConfig> {
  try {
    return await loadCliConfig()
  } catch (error) {
    if (!isNotFoundError(error)) throw error
    throw new CLIError(
      `${error.message}\nClassic mode needs a \`sanity.cli.*\`. To use the Blueprint instead: ${await getFix()}`,
      {exit: exitCodes.USAGE_ERROR},
    )
  }
}

/**
 * Fails early when a project inside a Blueprint imports `@sanity/blueprints/discovery` in its
 * `sanity.config.*` in classic mode, where nothing provides the resource bindings. Projects
 * outside a Blueprint aren't checked.
 *
 * @param fix - What to do instead, optionally built only when discovery is used
 */
export async function assertNoResourceDiscoveryInClassicMode(
  workDir: string,
  fix: (() => Promise<string>) | string,
  configPath?: string,
): Promise<void> {
  if (!hasBlueprintConfig(workDir) || !(await usesResourceDiscovery(workDir, configPath))) return
  const guidance = typeof fix === 'string' ? fix : await fix()
  throw new CLIError(
    `This project uses \`@sanity/blueprints/discovery\`, which only works with its Blueprint. ${guidance}`,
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
