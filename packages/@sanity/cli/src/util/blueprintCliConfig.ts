import {type CliConfig, isNotFoundError, subdebug} from '@sanity/cli-core'

import {hasBlueprintConfig} from './checkoutBlueprint.js'

const debug = subdebug('blueprintCliConfig')

/**
 * Loads the CLI config, falling back to an empty one when `sanity.cli.*` is missing and the
 * project is inside a Blueprint, which holds its settings instead. Elsewhere a missing CLI
 * config is still an error.
 *
 * @internal
 */
export async function getCliConfigOrBlueprintDefault(
  loadCliConfig: () => Promise<CliConfig>,
  workDir: string,
): Promise<CliConfig> {
  try {
    return await loadCliConfig()
  } catch (error) {
    if (!isNotFoundError(error) || !hasBlueprintConfig(workDir)) throw error
    debug('No CLI config in %s, using an empty one inside a Blueprint', workDir)
    return {}
  }
}
