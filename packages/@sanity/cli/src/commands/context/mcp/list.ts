import {type FlagInput} from '@oclif/core/interfaces'
import {exitCodes, SanityCommand, subdebug} from '@sanity/cli-core'
import {getErrorMessage} from '@sanity/cli-core/errors'

import {
  MissingOrganizationError,
  resolveOrganizationId,
} from '../../../actions/context/resolveOrganizationId.js'
import {contextTable} from '../../../actions/context/table.js'
import {resolveBlueprintMode} from '../../../actions/targets/blueprintMode.js'
import {listMcpEndpoints} from '../../../services/context.js'
import {getCheckoutBlueprint} from '../../../util/checkoutBlueprint.js'
import {getBlueprintsFlag, getOrganizationFlag} from '../../../util/sharedFlags.js'

const listMcpDebug = subdebug('context:mcp:list')

export class ListMcpEndpointsCommand extends SanityCommand<typeof ListMcpEndpointsCommand> {
  static override description = 'List Context MCP endpoints in an organization'

  static override enableJsonFlag = true

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %>',
      description: 'List MCP endpoints, selecting the organization interactively',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --organization org-abc123 --json',
      description: 'Output the MCP endpoints of a specific organization as JSON',
    },
  ]

  static override flags = {
    ...getBlueprintsFlag(),
    ...getOrganizationFlag({
      description: 'Organization to list MCP endpoints for',
      semantics: 'override',
    }),
  } satisfies FlagInput

  public async run(): Promise<void> {
    const {blueprints, json, organization} = this.flags
    const mode = resolveBlueprintMode(blueprints)

    let configuredOrganizationId
    if (mode === 'classic') {
      configuredOrganizationId = (await this.tryGetCliConfig()).app?.organizationId
    } else if (!organization) {
      try {
        const link = getCheckoutBlueprint()
        if (link && 'scopeId' in link && link.scopeType === 'organization') {
          configuredOrganizationId = link.scopeId
        }
      } catch (cause) {
        listMcpDebug('Error reading the local Blueprint Stack link', cause)
        throw new MissingOrganizationError(
          'Could not read the local Blueprint Stack link. Check `.sanity/blueprint.config.json` or pass `--organization`.',
        )
      }
    }
    const organizationId = await resolveOrganizationId({
      configuredOrganizationId,
      flagOrganizationId: organization,
      unattended: mode === 'blueprints' || this.isUnattended(),
    })

    let endpoints
    try {
      endpoints = await listMcpEndpoints(organizationId)
    } catch (error) {
      listMcpDebug('Error listing MCP endpoints', error)
      this.error(`Failed to list MCP endpoints: ${getErrorMessage(error)}`, {
        exit: exitCodes.RUNTIME_ERROR,
      })
    }

    if (json) {
      this.logJson(endpoints)
      return
    }

    if (endpoints.length === 0) {
      this.log('No MCP endpoints found')
      return
    }

    const table = contextTable({
      columns: [
        {alignment: 'left', name: 'name', title: 'Name'},
        {alignment: 'left', name: 'title', title: 'Title'},
        {alignment: 'left', name: 'sources', title: 'Sources'},
        {alignment: 'left', name: 'url', title: 'URL'},
      ],
    })

    for (const {name, sources, title, url} of endpoints) {
      table.addRow({name, sources: sources.map((source) => source.id).join(', '), title, url})
    }

    this.log(table.render())
  }
}
