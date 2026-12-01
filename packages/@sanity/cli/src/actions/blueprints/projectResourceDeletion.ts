import {CLIError} from '@oclif/core/errors'
import {type BlueprintResource} from '@sanity/blueprints'
import {type DeployedStack, loadBlueprintFile} from '@sanity/blueprints/resolve'
import {exitCodes} from '@sanity/cli-core'

import {getDeployedStack} from '../../services/blueprints.js'
import {getProjectById} from '../../services/projects.js'
import {getCheckoutBlueprint, getCheckoutManifest} from '../../util/checkoutBlueprint.js'

interface ProjectResourceDeletion {
  id: string
  label: string
  matchesDeclaration: (resource: BlueprintResource, resolve: (value: unknown) => unknown) => boolean
  projectId: string
  type: string
}

export async function assertProjectResourceDeletionAllowed({
  id,
  label,
  matchesDeclaration,
  projectId,
  type,
}: ProjectResourceDeletion): Promise<void> {
  let problem: string | undefined
  try {
    const checkout = getCheckoutBlueprint()
    if (!checkout) return
    const scopeId =
      checkout.scopeType === 'project'
        ? projectId
        : (await getProjectById(projectId)).organizationId
    if (checkout.scopeId !== scopeId) return

    const stack = await getDeployedStack(checkout)
    const externalId = `${projectId}:${id}`
    const deployed = stack.resources.some(
      (resource) => resource.type === type && resource.externalId === externalId,
    )
    if (deployed) {
      problem = managedResourceDeletionMessage(label, stack.name)
    } else {
      const path = getCheckoutManifest(checkout)
      if (!path) return
      const {blueprint} = await loadBlueprintFile(path)
      const resolve = (value: unknown) => resolveValue(value, blueprint.values, stack)
      const defaultProject =
        checkout.scopeType === 'project' ? checkout.scopeId : stack.defaultProjectId
      const declared = (blueprint.resources ?? []).some((resource) => {
        if (resource.type !== type) return false
        const action = resource.lifecycle?.ownershipAction
        if (action?.type === 'detach' || action?.type === 'reference') return false
        if (action?.type === 'attach') {
          const attachedId = Number.isSafeInteger(action.id) ? String(action.id) : action.id
          return (
            'projectId' in action &&
            action.projectId === projectId &&
            (attachedId === id || attachedId === externalId)
          )
        }

        const declaredProject = 'project' in resource ? resolve(resource.project) : undefined
        return (
          (declaredProject ?? defaultProject) === projectId && matchesDeclaration(resource, resolve)
        )
      })
      if (declared) {
        problem = `The local Blueprint declares ${label}. Update the declaration, then run \`sanity blueprints plan\`.`
      }
    }
  } catch (cause) {
    throw new CLIError(
      new Error(
        `Could not check Blueprint ownership of ${label}. Check the local Stack link, manifest, and Stack access, then retry.`,
        {cause},
      ),
      {exit: exitCodes.RUNTIME_ERROR},
    )
  }

  if (problem) {
    throw new CLIError(problem, {
      exit: exitCodes.USAGE_ERROR,
    })
  }
}

export function managedResourceDeletionMessage(label: string, stackName?: string): string {
  const owner = stackName ? `Blueprint Stack "${stackName}"` : 'A Blueprint'
  return `${owner} manages ${label}. Update its lifecycle in the Blueprint, then run \`sanity blueprints plan\`.`
}

function resolveValue(
  value: unknown,
  values: Record<string, unknown> | undefined,
  stack: DeployedStack,
): unknown {
  if (typeof value !== 'string') return value
  const valuePrefix = '$.values.'
  if (value.startsWith(valuePrefix)) return values?.[value.slice(valuePrefix.length)] ?? value

  const projectReference = /^\$\.resources\.(.+)\.id$/.exec(value)
  if (!projectReference) return value
  return (
    stack.resources.find(
      (resource) => resource.type === 'sanity.project' && resource.name === projectReference[1],
    )?.externalId ?? value
  )
}
