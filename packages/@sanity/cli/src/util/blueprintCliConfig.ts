import {type BlueprintStudioResource} from '@sanity/blueprints'
import {type CliConfig, isNotFoundError, subdebug} from '@sanity/cli-core'

const debug = subdebug('blueprintCliConfig')

/**
 * The CLI config for a studio, with the settings of the blueprint's matching `defineStudio`.
 *
 * @internal
 */
export interface StudioCliConfig {
  /** Defaults for the `sanity build` flags, from the matching `defineStudio` */
  buildDefaults: {minify?: boolean; sourceMap?: boolean}
  cliConfig: CliConfig
}

/**
 * Loads the CLI config for a studio in Blueprints mode, so `sanity dev`, `sanity build` and
 * `sanity preview` build it the way a Blueprints deploy does.
 *
 * `sanity.cli.*` is optional. The `defineStudio` is the only source of `vite`, `reactCompiler` and
 * `autoUpdates.enabled` (as `deployment.autoUpdates`), plus `minify` and `sourceMap` as
 * `sanity build` flag defaults, as at deploy. Those settings in `sanity.cli.*` are ignored, with a
 * warning. Options only `sanity.cli.*` has still come from there.
 *
 * @internal
 */
export async function getBlueprintStudioCliConfig(options: {
  loadCliConfig: () => Promise<CliConfig>
  studio: BlueprintStudioResource
  warn: (message: string) => void
}): Promise<StudioCliConfig> {
  const {loadCliConfig, studio, warn} = options

  let cliConfig: CliConfig | undefined
  try {
    cliConfig = await loadCliConfig()
  } catch (error) {
    if (!isNotFoundError(error)) throw error
    debug('No CLI config, using an empty one in Blueprints mode')
  }

  const {autoUpdates, deployment, reactCompiler, vite, ...rest} = cliConfig ?? {}
  const warnIgnored = (cliName: string, studioName: string) =>
    warn(
      `\`${cliName}\` is set in sanity.cli.ts, but Blueprints mode doesn't use it. ` +
        `Set \`${studioName}\` in the blueprint's defineStudio('${studio.name}') instead, ` +
        'which is what deploys use, or run with --no-blueprints.',
    )
  if (vite !== undefined) warnIgnored('vite', 'vite')
  if (reactCompiler !== undefined) warnIgnored('reactCompiler', 'reactCompiler')
  if (deployment?.autoUpdates !== undefined) {
    warnIgnored('deployment.autoUpdates', 'autoUpdates.enabled')
  }
  if (autoUpdates !== undefined) warnIgnored('autoUpdates', 'autoUpdates.enabled')

  const {autoUpdates: _ignored, ...otherDeployment} = deployment ?? {}
  const studioAutoUpdates = studio.autoUpdates?.enabled
  const merged: CliConfig = {
    ...rest,
    ...(studio.vite === undefined ? {} : {vite: studio.vite}),
    ...(studio.reactCompiler === undefined ? {} : {reactCompiler: studio.reactCompiler}),
  }
  if (deployment !== undefined || studioAutoUpdates !== undefined) {
    merged.deployment = {
      ...otherDeployment,
      ...(studioAutoUpdates === undefined ? {} : {autoUpdates: studioAutoUpdates}),
    }
  }

  return {buildDefaults: {minify: studio.minify, sourceMap: studio.sourceMap}, cliConfig: merged}
}
