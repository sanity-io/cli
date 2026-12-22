import {exitCodes, getSanityUrl, SanityCommand, subdebug} from '@sanity/cli-core'
import open from 'open'

import {resolveBlueprintMode} from '../../actions/targets/blueprintMode.js'
import {readProjectTarget} from '../../actions/targets/targetEnvironment.js'
import {promptForProject} from '../../prompts/promptForProject.js'
import {getProjectById} from '../../services/projects.js'
import {getBlueprintsFlag, getProjectIdFlag} from '../../util/sharedFlags.js'

const createHookDebug = subdebug('hook:create')

export class CreateHookCommand extends SanityCommand<typeof CreateHookCommand> {
  static override description = 'Create a new webhook for the project'
  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %>',
      description: 'Create a new webhook for the project',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --project abc123',
      description: 'Create a webhook for a specific project',
    },
  ]

  static override flags = {
    ...getBlueprintsFlag(),
    ...getProjectIdFlag({
      description: 'Project ID to create webhook for',
      semantics: 'override',
    }),
  }

  static override hiddenAliases: string[] = ['hook:create']

  public async run() {
    if (resolveBlueprintMode(this.flags.blueprints) === 'blueprints') {
      this.error(
        'Blueprints mode is active. Add the webhook to your Blueprint, then run `sanity blueprints plan` and `sanity blueprints deploy`. To open Dashboard, rerun with `--no-blueprints`.',
        {exit: exitCodes.USAGE_ERROR},
      )
    }

    const projectId =
      readProjectTarget(this.flags.project) ??
      (await this.getProjectId({
        fallback: () =>
          promptForProject({requiredPermissions: [{grant: 'read', permission: 'sanity.project'}]}),
      }))

    let projectInfo: {organizationId?: string | null}
    try {
      projectInfo = await getProjectById(projectId)
    } catch (error) {
      const err = error as Error
      createHookDebug(`Error fetching project info for project ${projectId}`, err)
      this.error(`Failed to fetch project information:\n${err.message}`, {
        exit: exitCodes.RUNTIME_ERROR,
      })
    }

    const organizationId = projectInfo.organizationId || 'personal'
    const manageUrl = getSanityUrl(
      `/organizations/${organizationId}/project/${projectId}/api/webhooks/new`,
    )

    if (this.isUnattended()) {
      this.log(`Create a webhook at ${manageUrl}`)
      return
    }

    this.log(`Opening ${manageUrl}`)

    try {
      await open(manageUrl)
    } catch (error) {
      const err = error as Error
      createHookDebug('Error opening browser', err)
      this.error(`Failed to open browser:\n${err.message}`, {exit: exitCodes.RUNTIME_ERROR})
    }
  }
}
