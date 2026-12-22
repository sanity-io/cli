import {ProjectRootNotFoundError, type ProjectRootResult} from '@sanity/cli-core'

import {promptForProject} from '../../prompts/promptForProject.js'
import {withBlueprintResourceBindings} from '../../util/withBlueprintResourceBindings.js'
import {getLinkedStudioProjectId} from './getLinkedStudioProjectId.js'

export async function getStudioProjectOrPrompt({
  blueprints,
  getProjectRoot,
}: {
  blueprints?: boolean
  getProjectRoot: () => Promise<ProjectRootResult>
}): Promise<string> {
  let root: ProjectRootResult | undefined
  try {
    root = await getProjectRoot()
  } catch (error) {
    if (!(error instanceof ProjectRootNotFoundError)) throw error
  }

  if (root?.type === 'studio') {
    const {directory: workDir} = root
    const studioProject = await withBlueprintResourceBindings(
      {blueprints, checkClassicDiscovery: false, workDir},
      (declared) => (declared ? getLinkedStudioProjectId(workDir) : undefined),
    )
    if (studioProject) return studioProject
  }

  return promptForProject({})
}
