import {Flags} from '@oclif/core'
import {type FlagInput} from '@oclif/core/interfaces'
import {exitCodes, SanityCommand, subdebug} from '@sanity/cli-core'
import {getErrorMessage} from '@sanity/cli-core/errors'
import {confirm} from '@sanity/cli-core/ux'
import {isHttpError} from '@sanity/client'

import {
  findMcpEndpoint,
  mcpEndpointNameArg,
  mcpEndpointOrganizationFlag,
} from '../../../actions/context/mcpEndpoint.js'
import {
  MissingOrganizationError,
  resolveOrganizationId,
} from '../../../actions/context/resolveOrganizationId.js'
import {resolveBlueprintMode} from '../../../actions/targets/blueprintMode.js'
import {
  deleteMcpEndpoint,
  describeBlueprintManager,
  getMcpEndpointBlueprintOwnership,
} from '../../../services/context.js'
import {getCheckoutBlueprint} from '../../../util/checkoutBlueprint.js'
import {getBlueprintsFlag} from '../../../util/sharedFlags.js'

const deleteMcpDebug = subdebug('context:mcp:delete')

export class DeleteMcpEndpointCommand extends SanityCommand<typeof DeleteMcpEndpointCommand> {
  static override args = {
    name: mcpEndpointNameArg,
  }

  static override description =
    'Delete a Context MCP endpoint, which disconnects any agents using it'

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %> support',
      description: 'Delete an MCP endpoint after confirmation',
    },
    {
      command: '<%= config.bin %> <%= command.id %> support --yes',
      description: 'Delete an MCP endpoint without confirmation prompt',
    },
  ]

  static override flags = {
    ...getBlueprintsFlag(),
    ...mcpEndpointOrganizationFlag,
    yes: Flags.boolean({
      char: 'y',
      default: false,
      description: 'Skip confirmation prompt (unattended mode)',
    }),
  } satisfies FlagInput

  public async run(): Promise<void> {
    const {name} = this.args
    const {blueprints, organization, yes: skipConfirmation} = this.flags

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
        deleteMcpDebug('Error reading the local Blueprint Stack link', cause)
        throw new MissingOrganizationError(
          'Could not read the local Blueprint Stack link. Check `.sanity/blueprint.config.json` or pass `--organization`.',
        )
      }
    }
    const organizationId = await resolveOrganizationId({
      configuredOrganizationId,
      flagOrganizationId: organization,
      // Not `isUnattended()`: `--yes` skips the confirmation, not the organization picker
      unattended: mode === 'blueprints' || !this.resolveIsInteractive(),
    })

    const endpoint = await findMcpEndpoint(organizationId, name)

    const ownership = await getMcpEndpointBlueprintOwnership(organizationId, endpoint)
    if (ownership.managed) {
      const manager = describeBlueprintManager(ownership.stackName)
      this.error(
        `${manager} manages MCP endpoint "${name}", so the next deploy would recreate it. To delete it, remove it from the blueprint and run \`sanity blueprints deploy\`.`,
        {exit: exitCodes.USAGE_ERROR},
      )
    }

    if (this.isUnattended() && !skipConfirmation) {
      this.error('Deletion requires confirmation. Pass `--yes` to delete the MCP endpoint.', {
        exit: exitCodes.USAGE_ERROR,
      })
    }

    if (!skipConfirmation) {
      const confirmed = await confirm({
        default: false,
        message: `Delete MCP endpoint "${name}"? Agents connected through it lose access.`,
      })

      if (!confirmed) {
        this.log('MCP endpoint not deleted')
        this.exit(exitCodes.USER_ABORT)
      }
    }

    try {
      await deleteMcpEndpoint(organizationId, endpoint.name)
      this.log('MCP endpoint deleted')
    } catch (error) {
      deleteMcpDebug('Error deleting MCP endpoint', error)
      if (isHttpError(error) && error.statusCode === 404) {
        this.error(`MCP endpoint "${name}" not found`, {exit: exitCodes.RUNTIME_ERROR})
      }
      this.error(`Failed to delete MCP endpoint: ${getErrorMessage(error)}`, {
        exit: exitCodes.RUNTIME_ERROR,
      })
    }
  }
}
