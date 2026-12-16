import {StackReadError} from '@sanity/blueprints/resolve'
import {
  RESOURCE_BINDINGS_ENV,
  RESOURCE_BINDINGS_ERROR_ENV,
  type ResourceBinding,
} from '@sanity/cli-core/tasks'

import {getDeployedStack} from '../services/blueprints.js'
import {getCheckoutBlueprint} from '../util/checkoutBlueprint.js'

const ERROR_PREFIX =
  "Couldn't load the Blueprint resources that this studio looks up with `resources`."

/**
 * Returns a function that resolves the resource bindings for `workDir` once per process.
 *
 * A failure is not cached, so a later call retries. Every result is also written to
 * `process.env`, so the studio workers `sanity dev` starts afterwards (schema extraction,
 * the workbench manifest) load the config with the same bindings, or the same error.
 *
 * @internal
 */
export function createResourceBindingsResolver(
  workDir: string,
  read: (workDir: string) => Promise<ResourceBinding[]> = readResourceBindings,
): () => Promise<ResourceBinding[]> {
  let resolved: Promise<ResourceBinding[]> | undefined

  return () => {
    resolved ??= read(workDir).then(
      (bindings) => {
        process.env[RESOURCE_BINDINGS_ENV] = JSON.stringify(bindings)
        delete process.env[RESOURCE_BINDINGS_ERROR_ENV]
        return bindings
      },
      (error: unknown) => {
        resolved = undefined
        process.env[RESOURCE_BINDINGS_ERROR_ENV] =
          error instanceof Error ? error.message : String(error)
        delete process.env[RESOURCE_BINDINGS_ENV]
        throw error
      },
    )
    return resolved
  }
}

/**
 * Reads every deployed resource of the Stack linked to `workDir` that has an external ID.
 *
 * @internal
 */
export async function readResourceBindings(workDir: string): Promise<ResourceBinding[]> {
  const link = getCheckoutBlueprint(workDir)
  if (!link) {
    throw new Error(
      `${ERROR_PREFIX}\nNo Stack is linked to ${workDir}.\n` +
        'Run `sanity blueprints deploy` to create and deploy one, or `sanity blueprints config --edit` to link an existing Stack.',
    )
  }
  if ('incompleteLink' in link) {
    throw new Error(
      `${ERROR_PREFIX}\nThe Stack link in .sanity/blueprint.config.json has no Stack, project or organization ID.\n` +
        'Run `sanity blueprints config --edit` to fix it.',
    )
  }

  const {scopeId, scopeType, stackId} = link
  let resources: {externalId?: string | null; name: string; type: string}[]
  try {
    ;({resources} = await getDeployedStack({scopeId, scopeType, stackId}))
  } catch (cause) {
    throw new Error(`${ERROR_PREFIX}\n${stackReadMessage(stackId, cause)}`, {cause})
  }

  const bindings = resources.flatMap(({externalId, name, type}) =>
    externalId ? [{id: externalId, name, type}] : [],
  )
  if (bindings.length === 0) {
    throw new Error(
      `${ERROR_PREFIX}\nStack ${stackId} hasn't been deployed yet, so its resources have no IDs. ` +
        'Local development needs a deployment first.\nRun `sanity blueprints deploy`, then restart `sanity dev`.',
    )
  }
  return bindings
}

function stackReadMessage(stackId: string, cause: unknown): string {
  if (cause instanceof StackReadError) {
    if (cause.status === 401) {
      return `Your login wasn't accepted when reading Stack ${stackId}. Run \`sanity login\` again, or check SANITY_AUTH_TOKEN.`
    }
    if (cause.status === 403) {
      return `You don't have access to Stack ${stackId}. Ask a project or organization admin for access.`
    }
    if (cause.status === 404) {
      return `Stack ${stackId} wasn't found. Check the link with \`sanity blueprints config --edit\`.`
    }
    return `Stack ${stackId} couldn't be read (${cause.status}). Check your connection and try again.`
  }
  return cause instanceof Error ? cause.message : String(cause)
}
