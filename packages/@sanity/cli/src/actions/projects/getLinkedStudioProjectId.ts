import {getStudioConfig} from '@sanity/cli-core'

import {hasBlueprintConfig} from '../../util/checkoutBlueprint.js'

export async function getLinkedStudioProjectId(
  workDir: string,
  dataset?: string,
): Promise<string | undefined> {
  if (!hasBlueprintConfig(workDir)) return

  const config = await getStudioConfig(workDir, {resolvePlugins: false})
  const workspaces = Array.isArray(config) ? config : [config]
  const projects = new Set(
    workspaces
      .filter((workspace) => !dataset || workspace.dataset === dataset)
      .map((workspace) => workspace.projectId),
  )
  if (projects.size === 1) return projects.values().next().value || undefined
}
