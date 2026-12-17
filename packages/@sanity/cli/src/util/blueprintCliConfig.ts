import {type BlueprintStudioResource} from '@sanity/blueprints'
import {type CliConfig, isNotFoundError, subdebug} from '@sanity/cli-core'

const debug = subdebug('blueprintCliConfig')

/**
 * Loads the CLI config for a studio in Blueprints mode, so `sanity dev`, `sanity build` and
 * `sanity preview` build it the way a Blueprints deploy does.
 *
 * `sanity.cli.*` is optional. The `defineStudio` is the only source of `vite`, `reactCompiler` and
 * `autoUpdates.enabled` (as `deployment.autoUpdates`), as at deploy. Those settings in
 * `sanity.cli.*` are ignored, with a warning. Options only `sanity.cli.*` has still come from there.
 * The studio workers (schema extraction, the workbench manifest) load `sanity.cli.*` themselves,
 * so they still apply its `vite`.
 *
 * @internal
 */
export async function getBlueprintStudioCliConfig(options: {
  loadCliConfig: () => Promise<CliConfig>
  studio: BlueprintStudioResource
  warn: (message: string) => void
}): Promise<CliConfig> {
  const {loadCliConfig, studio, warn} = options

  let cliConfig: CliConfig | undefined
  try {
    cliConfig = await loadCliConfig()
  } catch (error) {
    if (!isNotFoundError(error)) throw error
    debug('No CLI config, using an empty one in Blueprints mode')
  }

  const {autoUpdates, deployment, reactCompiler, vite, ...rest} = cliConfig ?? {}
  const warnIgnored = (cliName: string, studioName: string, usage = "doesn't use it") =>
    warn(
      `\`${cliName}\` is set in sanity.cli, but Blueprints mode ${usage}. ` +
        `Set \`${studioName}\` in the blueprint's defineStudio('${studio.name}') instead, ` +
        'which is what deploys use, or run with --no-blueprints.',
    )
  if (vite !== undefined) {
    warnIgnored(
      'vite',
      'vite',
      'only uses it for schema extraction and the workbench manifest, not to build the studio',
    )
  }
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

  return merged
}
