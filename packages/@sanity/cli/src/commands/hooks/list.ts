import {exitCodes, SanityCommand, subdebug} from '@sanity/cli-core'

import {type Hook} from '../../actions/hook/types'
import {resolveBlueprintMode} from '../../actions/targets/blueprintMode.js'
import {resolveProjectForCommand} from '../../actions/targets/resolveProjectForCommand.js'
import {listHooksForProject} from '../../services/hooks.js'
import {getBlueprintsFlag, getProjectIdFlag} from '../../util/sharedFlags.js'

const listHookDebug = subdebug('hook:list')

export class List extends SanityCommand<typeof List> {
  static override description = 'List webhooks for the project'
  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %>',
      description: 'List webhooks for the project',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --project abc123',
      description: 'List webhooks for a specific project',
    },
  ]

  static override flags = {
    ...getBlueprintsFlag(),
    ...getProjectIdFlag({
      description: 'Project ID to list webhooks for',
      semantics: 'override',
    }),
  }

  static override hiddenAliases: string[] = ['hook:list']

  public async run() {
    const {flags} = await this.parse(List)
    const mode = resolveBlueprintMode(flags.blueprints)
    const projectId = await resolveProjectForCommand(
      this,
      flags,
      [{grant: 'read', permission: 'sanity.project.webhooks'}],
      mode,
    )

    let hooks: Hook[]
    try {
      hooks = await listHooksForProject(projectId)
    } catch (error) {
      const err = error as Error

      listHookDebug(`Error fetching hooks for project ${projectId}`, err)
      this.error(`Hook list retrieval failed:\n${err.message}`, {exit: exitCodes.RUNTIME_ERROR})
    }

    if (hooks.length === 0) {
      this.log(`No webhooks found in project "${projectId}".`)
      if (mode === 'blueprints') {
        this.log('To add a webhook, update your Blueprint and run `sanity blueprints deploy`.')
      } else {
        this.log(`To add a webhook, run \`sanity hooks create --project ${projectId}\`.`)
      }
      return
    }

    for (const hook of hooks) {
      this.log(`Name: ${hook.name}`)
      this.log(`Dataset: ${hook.dataset}`)
      this.log(`URL: ${hook.url}`)

      if (hook.type === 'document') {
        this.log(`HTTP method: ${hook.httpMethod}`)

        if (hook.description) {
          this.log(`Description: ${hook.description}`)
        }
      }

      this.log('')
    }
  }
}
