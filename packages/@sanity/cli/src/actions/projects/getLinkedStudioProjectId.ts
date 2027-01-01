import {getStudioConfig, subdebug} from '@sanity/cli-core'

import {hasBlueprintConfig} from '../../util/checkoutBlueprint.js'

const debug = subdebug('targets:studioProject')

export async function getLinkedStudioProjectId(
  workDir: string,
  dataset?: string,
): Promise<string | undefined> {
  if (!hasBlueprintConfig(workDir)) return

  const config = await getStudioConfig(workDir, {resolvePlugins: false}).catch((error: unknown) => {
    debug('Could not read the Studio project: %s', error)
  })
  if (!config) return
  const workspaces = Array.isArray(config) ? config : [config]
  const projects = new Set(
    workspaces
      .filter((workspace) => !dataset || workspace.dataset === dataset)
      .map((workspace) => workspace.projectId),
  )
  if (projects.size === 1) return projects.values().next().value || undefined
}
