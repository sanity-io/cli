import {CLIError} from '@oclif/core/errors'
import {exitCodes} from '@sanity/cli-core'
import {RESOURCE_BINDINGS_ENV, RESOURCE_BINDINGS_ERROR_ENV} from '@sanity/cli-core/tasks'

import {readResourceBindings, usesResourceDiscovery} from '../../server/resourceBindings.js'
import {getClassicModeFix, resolveStudioBlueprintMode} from '../targets/blueprintMode.js'

export async function getSchemaWorkerEnv(
  workDir: string,
  blueprints: boolean | undefined,
  configPath?: string,
): Promise<NodeJS.ProcessEnv | undefined> {
  if (!(await usesResourceDiscovery(workDir, configPath))) return undefined

  const mode = await resolveStudioBlueprintMode(blueprints, workDir, configPath)
  switch (mode.reason) {
    case 'declared': {
      const bindings = await readResourceBindings(workDir)
      const env: NodeJS.ProcessEnv = {
        ...process.env,
        [RESOURCE_BINDINGS_ENV]: JSON.stringify(bindings),
      }
      delete env[RESOURCE_BINDINGS_ERROR_ENV]
      return env
    }
    case 'no-blueprint':
    case 'not-a-studio': {
      return undefined
    }
    default: {
      throw new CLIError(
        `This project uses \`@sanity/blueprints/discovery\`, which only works with its Blueprint. ${getClassicModeFix(mode, workDir)}`,
        {exit: exitCodes.USAGE_ERROR},
      )
    }
  }
}
