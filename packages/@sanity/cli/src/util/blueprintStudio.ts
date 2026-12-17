import {dirname, resolve} from 'node:path'

import {type BlueprintStudioResource} from '@sanity/blueprints'
import {readBlueprint} from '@sanity/blueprints/resolve'
import {importModule, subdebug} from '@sanity/cli-core'

import {findCheckoutBlueprintFile} from './checkoutBlueprint.js'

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
 * The result of looking for the blueprint that declares a studio.
 *
 * @internal
 */
export type BlueprintStudioLookup =
  | (BlueprintStudio & {status: 'loaded'})
  | {blueprintPath: string; status: 'unreadable'}
  | {status: 'missing'}

/**
 * Loads the nearest blueprint file above `workDir`, no higher than the git root, and finds the
 * `defineStudio` whose `root` is `workDir`. A blueprint that can't be loaded is reported through
 * `warn`.
 *
 * @internal
 */
export async function findBlueprintStudio(
  workDir: string,
  warn: (message: string) => void,
): Promise<BlueprintStudioLookup> {
  const blueprintPath = findCheckoutBlueprintFile(workDir)
  if (!blueprintPath) return {status: 'missing'}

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
    return {blueprintPath, status: 'unreadable'}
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
  return {blueprintPath, status: 'loaded', studio}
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
