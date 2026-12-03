import {CLIError} from '@oclif/core/errors'
import {type DeployedStack, loadBlueprintFile} from '@sanity/blueprints/resolve'
import {exitCodes} from '@sanity/cli-core'

import {getDeployedStack} from '../../services/blueprints.js'
import {getProjectById} from '../../services/projects.js'
import {getCheckoutBlueprint, getCheckoutManifest} from '../../util/checkoutBlueprint.js'

const DATASET_TYPE = 'sanity.project.dataset'

export async function assertDatasetDeletionAllowed(
  projectId: string,
  datasetName: string,
): Promise<void> {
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
    const deployed = stack.resources.some(
      (resource) =>
        resource.type === DATASET_TYPE && resource.externalId === `${projectId}:${datasetName}`,
    )
    if (deployed) {
      problem = managedDatasetDeletionMessage(datasetName, stack.name)
    } else {
      const path = getCheckoutManifest(checkout)
      if (!path) return
      const {blueprint} = await loadBlueprintFile(path)
      const declared = (blueprint.resources ?? []).some((resource) => {
        if (resource.type !== DATASET_TYPE) return false
        const action = resource.lifecycle?.ownershipAction
        if (action?.type === 'detach' || action?.type === 'reference') return false
        if (action?.type === 'attach') {
          return (
            'projectId' in action &&
            action.projectId === projectId &&
            (action.id === datasetName || action.id === `${projectId}:${datasetName}`)
          )
        }

        const declaredProject = 'project' in resource ? resource.project : undefined
        const declaredName = 'datasetName' in resource ? resource.datasetName : resource.name
        const values = blueprint.values
        return (
          (resolveValue(declaredProject, values, stack) ??
            (checkout.scopeType === 'project' ? checkout.scopeId : undefined)) === projectId &&
          resolveValue(declaredName, values, stack) === datasetName
        )
      })
      if (declared) {
        problem = `The local Blueprint declares dataset "${datasetName}". Update the declaration, then run \`sanity blueprints plan\`.`
      }
    }
  } catch (cause) {
    throw new CLIError(
      new Error(
        `Could not check Blueprint ownership of dataset "${datasetName}". Check the local Stack link, manifest, and Stack access, then retry.`,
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

export function managedDatasetDeletionMessage(datasetName: string, stackName?: string): string {
  const owner = stackName ? `Blueprint Stack "${stackName}"` : 'A Blueprint'
  return `${owner} manages dataset "${datasetName}". Update its lifecycle in the Blueprint, then run \`sanity blueprints plan\`.`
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
