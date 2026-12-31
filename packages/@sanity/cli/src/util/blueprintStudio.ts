import {dirname, resolve} from 'node:path'

import {type BlueprintStudioResource} from '@sanity/blueprints'
import {readBlueprint} from '@sanity/blueprints/resolve'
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

type NamedBlueprintStudioLookup =
  | BlueprintStudioLookup
  | {blueprintPath: string; status: 'ambiguous'}

/**
 * Loads the nearest blueprint file above `workDir`, no higher than the git root, and finds the
 * `defineStudio` with the requested name or whose `root` is `workDir`.
 *
 * @internal
 */
export function findBlueprintStudio(workDir: string): Promise<BlueprintStudioLookup>
export function findBlueprintStudio(
  workDir: string,
  name: string,
): Promise<NamedBlueprintStudioLookup>
export async function findBlueprintStudio(
  workDir: string,
  name?: string,
): Promise<NamedBlueprintStudioLookup> {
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
