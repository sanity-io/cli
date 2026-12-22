import {type CliConfig, isNotFoundError} from '@sanity/cli-core'

export async function loadOptionalCliConfig(load: () => Promise<CliConfig>): Promise<CliConfig> {
  try {
    return await load()
  } catch (error) {
    if (!isNotFoundError(error)) throw error
    return {}
  }
}
