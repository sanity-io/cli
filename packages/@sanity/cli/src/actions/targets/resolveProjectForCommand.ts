import {ProjectRootNotFoundError, type SanityCommandInterface} from '@sanity/cli-core'

import {promptForProject} from '../../prompts/promptForProject.js'
import {type RequiredPermission} from '../../types/grants.js'
import {type BlueprintMode} from './blueprintMode.js'
import {resolveCommandTarget} from './resolveCommandTarget.js'
import {readProjectTarget} from './targetEnvironment.js'

type ProjectCommand = Pick<SanityCommandInterface, 'getCliConfig' | 'getProjectId' | 'isUnattended'>

export async function resolveProjectForCommand(
  command: ProjectCommand,
  flags: {blueprints?: boolean; project?: string},
  requiredPermissions: RequiredPermission[],
  mode?: BlueprintMode,
): Promise<string> {
  if (mode === 'classic' || (mode === undefined && !flags.blueprints)) {
    return (
      readProjectTarget(flags.project) ??
      command.getProjectId(
        command.isUnattended()
          ? undefined
          : {fallback: () => promptForProject({requiredPermissions})},
      )
    )
  }

  const target = {
    project: flags.project,
    requiredProjectPermissions: requiredPermissions,
    unattended: command.isUnattended(),
  }
  if (mode === 'blueprints') {
    return (await resolveCommandTarget({...target, mode})).projectId
  }

  const {projectId} = await resolveCommandTarget({
    ...target,
    loadCliConfig: async () => {
      try {
        return await command.getCliConfig()
      } catch (error) {
        if (error instanceof ProjectRootNotFoundError) return {}
        throw error
      }
    },
  })
  return projectId
}
