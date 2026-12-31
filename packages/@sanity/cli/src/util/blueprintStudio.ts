import {dirname, resolve} from 'node:path'

import {type BlueprintStudioResource} from '@sanity/blueprints'
import {loadBlueprintFile} from '@sanity/blueprints/resolve'
import {importModule, subdebug} from '@sanity/cli-core'

import {findCheckoutBlueprintFile} from './checkoutBlueprint.js'
import {withProjectEnv} from './projectEnv.js'

const debug = subdebug('blueprintStudio')

/**
 * The result of looking for the blueprint that declares a studio.
 *
 * @internal
 */
export type BlueprintStudioLookup<Studio = BlueprintStudioResource> =
  | {blueprintPath: string; error: string; status: 'unreadable'}
  | {blueprintPath: string; status: 'loaded'; studio: Studio | undefined}
  | {status: 'missing'}

export type NamedBlueprintStudioLookup<Studio = BlueprintStudioResource> =
  | BlueprintStudioLookup<Studio>
  | {blueprintPath: string; status: 'ambiguous'}

/**
 * Loads the nearest Blueprint file within the checkout or project and finds the `defineStudio`
 * with the requested name or whose `root` is `workDir`.
 *
 * @internal
 */
export function findBlueprintStudio(
  workDir: string,
  name?: undefined,
  envMode?: string,
): Promise<BlueprintStudioLookup>
export function findBlueprintStudio(
  workDir: string,
  name: string,
  envMode?: string,
): Promise<NamedBlueprintStudioLookup>
export async function findBlueprintStudio(
  workDir: string,
  name?: string,
  envMode?: string,
): Promise<NamedBlueprintStudioLookup> {
  const file = findCheckoutBlueprintFile(workDir)
  if (!file) return {status: 'missing'}

  const {path: blueprintPath, realPath} = file
  let resources: unknown[]
  try {
    const load = () => loadBlueprintFile(blueprintPath, {loader: () => importModule(realPath)})
    const {blueprint} = await (envMode
      ? withProjectEnv(envMode, dirname(blueprintPath), load)
      : load())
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

  const candidates =
    name === undefined
      ? resources
      : resources.filter(
          (resource) =>
            typeof resource === 'object' &&
            resource !== null &&
            'name' in resource &&
            resource.name === name,
        )

  if (name !== undefined && candidates.length > 1) {
    return {blueprintPath, status: 'ambiguous'}
  }

  const blueprintDir = dirname(blueprintPath)
  const studioRoot = resolve(workDir)
  const studio = candidates.find(
    (resource): resource is BlueprintStudioResource =>
      isStudioResource(resource) &&
      (name !== undefined || resolve(blueprintDir, resource.root) === studioRoot),
  )
  debug(
    studio ? 'Found defineStudio(%s) in %s' : 'No matching defineStudio in %s',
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
