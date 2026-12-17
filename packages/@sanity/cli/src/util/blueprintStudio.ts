import {dirname, resolve} from 'node:path'

import {type BlueprintStudioResource} from '@sanity/blueprints'
import {findBlueprintFile, readBlueprint} from '@sanity/blueprints/resolve'
import {importModule, subdebug} from '@sanity/cli-core'

const debug = subdebug('blueprintStudio')

/**
 * The nearest blueprint file above `workDir` and the `defineStudio` in it whose `root` is
 * `workDir`, when it declares one.
 *
 * @internal
 */
export interface BlueprintStudio {
  blueprintPath: string
  studio: BlueprintStudioResource | undefined
}

/**
 * Loads the nearest blueprint file above `workDir` and finds the `defineStudio` whose `root` is
 * `workDir`. Returns `undefined` when there is no blueprint file, or when it can't be loaded, after
 * calling `warn` with the reason.
 *
 * @internal
 */
export async function findBlueprintStudio(
  workDir: string,
  warn: (message: string) => void,
): Promise<BlueprintStudio | undefined> {
  const blueprintPath = findBlueprintFile(workDir)
  if (!blueprintPath) return undefined

  let resources: unknown[]
  try {
    ;({resources} = await readBlueprint({
      env: null,
      loader: (path) => importModule(path),
      path: blueprintPath,
    }))
  } catch (error) {
    warn(
      `Couldn't read ${blueprintPath}, so its Blueprint settings don't apply: ${error instanceof Error ? error.message : String(error)}`,
    )
    return undefined
  }

  const blueprintDir = dirname(blueprintPath)
  const studioRoot = resolve(workDir)
  const studio = resources.find(
    (resource): resource is BlueprintStudioResource =>
      isStudioResource(resource) && resolve(blueprintDir, resource.root) === studioRoot,
  )
  debug(
    studio ? 'Found defineStudio(%s) in %s' : 'No defineStudio for this folder in %s',
    studio?.name ?? blueprintPath,
    blueprintPath,
  )
  return {blueprintPath, studio}
}

function isStudioResource(resource: unknown): resource is BlueprintStudioResource {
  return (
    typeof resource === 'object' &&
    resource !== null &&
    'type' in resource &&
    resource.type === 'sanity.studio' &&
    'root' in resource &&
    typeof resource.root === 'string'
  )
}
