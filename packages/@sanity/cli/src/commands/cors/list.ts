import {exitCodes, SanityCommand, subdebug} from '@sanity/cli-core'

import {resolveBlueprintMode} from '../../actions/targets/blueprintMode.js'
import {resolveProjectForCommand} from '../../actions/targets/resolveProjectForCommand.js'
import {type CorsOrigin, listCorsOrigins} from '../../services/cors.js'
import {getBlueprintsFlag, getProjectIdFlag} from '../../util/sharedFlags.js'

const listCorsDebug = subdebug('cors:list')

export class List extends SanityCommand<typeof List> {
  static override description = 'List CORS origins for the project'
  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %>',
      description: 'List CORS origins for the project',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --project abc123',
      description: 'List CORS origins for a specific project',
    },
  ]

  static override flags = {
    ...getBlueprintsFlag(),
    ...getProjectIdFlag({
      description: 'Project ID to list CORS origins for',
      semantics: 'override',
    }),
  }

  public async run(): Promise<void> {
    const {flags} = await this.parse(List)
    const projectId = await resolveProjectForCommand(
      this,
      flags,
      [{grant: 'read', permission: 'sanity.project.cors'}],
      resolveBlueprintMode(flags.blueprints),
    )

    let origins: CorsOrigin[]
    try {
      origins = await listCorsOrigins(projectId)
    } catch (error) {
      const err = error as Error

      listCorsDebug(`Error fetching CORS origins for project ${projectId}`, err)
      this.error(`CORS origins list retrieval failed:\n${err.message}`, {
        exit: exitCodes.RUNTIME_ERROR,
      })
    }

    if (origins.length === 0) {
      this.log('No CORS origins configured for this project.')
      return
    }

    // Output each origin on a new line, matching the original behavior
    this.log(origins.map((origin) => origin.origin).join('\n'))
  }
}
