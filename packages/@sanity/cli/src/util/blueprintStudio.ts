import {dirname, resolve} from 'node:path'

import {type BlueprintStudioResource} from '@sanity/blueprints'
import {loadBlueprintFile} from '@sanity/blueprints/resolve'
import {importModule, subdebug} from '@sanity/cli-core'

import {findCheckoutBlueprintFile} from './checkoutBlueprint.js'

const debug = subdebug('blueprintStudio')

/**
 * The result of looking for the blueprint that declares a studio.
 *
 * @internal
 */
export type BlueprintStudioLookup =
  | {blueprintPath: string; error: string; status: 'unreadable'}
  | {blueprintPath: string; status: 'loaded'; studio: BlueprintStudioResource | undefined}
  | {status: 'missing'}

/**
 * Loads the nearest Blueprint file within the checkout or project and finds the `defineStudio`
 * whose `root` is `workDir`.
 *
 * @internal
 */
export async function findBlueprintStudio(workDir: string): Promise<BlueprintStudioLookup> {
  const file = findCheckoutBlueprintFile(workDir)
  if (!file) return {status: 'missing'}

  const {path: blueprintPath, realPath} = file
  let resources: unknown[]
  try {
    const {blueprint} = await loadBlueprintFile(blueprintPath, {
      loader: () => importModule(realPath),
    })
    resources = blueprint.resources ?? []
    if (!Array.isArray(resources)) {
      throw new TypeError(`Invalid blueprint in ${blueprintPath}: \`resources\` must be an array`)
    }
  } catch (error) {
    debug('Could not load %s: %s', blueprintPath, error)
    return {
      blueprintPath,
      error: error instanceof Error ? error.message : String(error),
      status: 'unreadable',
    }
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
