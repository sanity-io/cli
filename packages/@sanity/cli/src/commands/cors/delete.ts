import {Args} from '@oclif/core'
import {exitCodes, SanityCommand, subdebug} from '@sanity/cli-core'
import {select} from '@sanity/cli-core/ux'

import {
  assertProjectResourceDeletionAllowed,
  managedResourceDeletionMessage,
} from '../../actions/blueprints/projectResourceDeletion.js'
import {resolveProjectForCommand} from '../../actions/targets/resolveProjectForCommand.js'
import {isBlueprintManagedError} from '../../services/blueprints.js'
import {type CorsOrigin, deleteCorsOrigin, listCorsOrigins} from '../../services/cors.js'
import {getProjectIdFlag, getWithBlueprintsFlag} from '../../util/sharedFlags.js'

const deleteCorsDebug = subdebug('cors:delete')

export class Delete extends SanityCommand<typeof Delete> {
  static override args = {
    origin: Args.string({
      description: 'Origin to delete (will prompt if not provided)',
      required: false,
    }),
  }

  static override description = 'Delete a CORS origin from the project'

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %>',
      description: 'Interactively select and delete a CORS origin',
    },
    {
      command: '<%= config.bin %> <%= command.id %> https://example.com',
      description: 'Delete a specific CORS origin',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --project abc123',
      description: 'Delete a CORS origin from a specific project',
    },
  ]

  static override flags = {
    ...getWithBlueprintsFlag(),
    ...getProjectIdFlag({
      description: 'Project ID to delete CORS origin from',
      semantics: 'override',
    }),
  }

  public async run(): Promise<void> {
    const {args, flags} = await this.parse(Delete)

    if (!args.origin && this.isUnattended()) {
      this.error('Origin is required. Pass it as the `<origin>` argument.', {
        exit: exitCodes.USAGE_ERROR,
      })
    }

    // Ensure we have project context
    const projectId = await resolveProjectForCommand(this, flags, [
      {grant: 'delete', permission: 'sanity.project.cors'},
    ])

    const {id: originId, origin} = await this.promptForOrigin(args.origin, projectId)
    const label = `CORS origin "${origin}"`
    if (flags['with-blueprints']) {
      await assertProjectResourceDeletionAllowed({
        id: String(originId),
        label,
        matchesDeclaration: (resource, resolve) => {
          const value = 'origin' in resource ? resolve(resource.origin) : undefined
          if (typeof value !== 'string') return false
          if (value.toLowerCase() === origin.toLowerCase()) return true

          const declared = URL.parse(value)
          return (
            (declared?.protocol === 'http:' || declared?.protocol === 'https:') &&
            declared.origin === URL.parse(origin)?.origin
          )
        },
        projectId,
        type: 'sanity.project.cors',
      })
    }

    try {
      await deleteCorsOrigin({originId, projectId})

      this.log('Origin deleted')
    } catch (error) {
      if (flags['with-blueprints'] && isBlueprintManagedError(error)) {
        this.error(managedResourceDeletionMessage(label), {exit: exitCodes.USAGE_ERROR})
      }
      const err = error as Error
      deleteCorsDebug(`Error deleting CORS origin ${originId} for project ${projectId}`, err)
      this.error(`Origin deletion failed:\n${err.message}`, {exit: exitCodes.RUNTIME_ERROR})
    }
  }

  private async promptForOrigin(
    specifiedOrigin: string | undefined,
    projectId: string,
  ): Promise<CorsOrigin> {
    let origins: CorsOrigin[]
    try {
      origins = await listCorsOrigins(projectId)
    } catch (error) {
      const err = error as Error
      deleteCorsDebug(`Error fetching CORS origins for project ${projectId}`, err)
      this.error(`Failed to fetch CORS origins:\n${err.message}`, {exit: exitCodes.RUNTIME_ERROR})
    }

    if (origins.length === 0) {
      this.error('No CORS origins configured for this project.', {exit: exitCodes.RUNTIME_ERROR})
    }

    // If origin is specified, find it in the list
    if (specifiedOrigin) {
      const specifiedOriginLower = specifiedOrigin.toLowerCase()
      const selectedOrigin = origins.find(
        (origin) => origin.origin.toLowerCase() === specifiedOriginLower,
      )

      if (!selectedOrigin) {
        this.error(`Origin "${specifiedOrigin}" not found`, {exit: exitCodes.RUNTIME_ERROR})
      }

      return selectedOrigin
    }

    // If no origin specified, prompt user to select one
    const choices = origins.map((origin) => ({
      name: origin.origin,
      value: origin.id,
    }))

    const selectedId = await select({
      choices,
      message: 'Select origin to delete',
    })

    const selectedOrigin = origins.find(({id}) => id === selectedId)
    if (!selectedOrigin) this.error('The selected CORS origin could not be found.')
    return selectedOrigin
  }
}
