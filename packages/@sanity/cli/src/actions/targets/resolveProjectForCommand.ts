import {type SanityCommandInterface} from '@sanity/cli-core'

import {promptForProject} from '../../prompts/promptForProject.js'
import {type RequiredPermission} from '../../types/grants.js'
import {resolveCommandTarget} from './resolveCommandTarget.js'

type ProjectCommand = Pick<SanityCommandInterface, 'getProjectId' | 'isUnattended' | 'output'>

export async function resolveProjectForCommand(
  command: ProjectCommand,
  flags: {project?: string; 'with-blueprints'?: boolean},
  requiredPermissions: RequiredPermission[],
): Promise<string> {
  if (!flags['with-blueprints']) {
    return command.getProjectId({fallback: () => promptForProject({requiredPermissions})})
  }

  const {projectId} = await resolveCommandTarget({
    project: flags.project,
    requiredProjectPermissions: requiredPermissions,
    unattended: command.isUnattended(),
    warn: command.output.logDiagnostic,
  })
  return projectId
}
