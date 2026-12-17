import {type CliConfig, isNotFoundError, subdebug} from '@sanity/cli-core'

const debug = subdebug('blueprintCliConfig')

/**
 * Loads the CLI config for a studio in Blueprints mode, falling back to an empty one when
 * `sanity.cli.*` is missing, since the blueprint holds the studio's settings instead.
 *
 * @internal
 */
export async function getCliConfigOrBlueprintDefault(
  loadCliConfig: () => Promise<CliConfig>,
): Promise<CliConfig> {
  try {
    return await loadCliConfig()
  } catch (error) {
    if (!isNotFoundError(error)) throw error
    debug('No CLI config, using an empty one in Blueprints mode')
    return {}
  }
}
