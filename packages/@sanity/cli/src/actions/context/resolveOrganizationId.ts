import {CLIError} from '@oclif/core/errors'
import {exitCodes, subdebug} from '@sanity/cli-core'

import {promptForOrganization} from '../../prompts/promptForOrganization.js'
import {getCheckoutBlueprint} from '../../util/checkoutBlueprint.js'
import {describeStackLinkProblem, StackLinkReadError} from '../../util/stackLinkError.js'
import {type BlueprintMode} from '../targets/blueprintMode.js'

const debug = subdebug('context:organization')

/** The organization could not be determined and prompting is not possible. */
export class MissingOrganizationError extends CLIError {
  constructor(message: string) {
    super(message, {exit: exitCodes.USAGE_ERROR})
  }
}

/**
 * Resolve the organization from the flag, the linked Stack in Blueprints mode,
 * or the CLI config and interactive prompt in classic mode. Callers can opt in
 * to using their configured organization when the link has no organization.
 */
export async function resolveOrganizationId(options: {
  allowConfiguredOrganizationFallback?: boolean
  configuredOrganizationId: string | undefined
  flagOrganizationId: string | undefined
  mode?: BlueprintMode
  unattended: boolean
}): Promise<string> {
  const {
    allowConfiguredOrganizationFallback,
    configuredOrganizationId,
    flagOrganizationId,
    mode,
    unattended,
  } = options

  if (flagOrganizationId) return flagOrganizationId

  if (mode === 'blueprints') {
    let link: ReturnType<typeof getCheckoutBlueprint>
    try {
      link = getCheckoutBlueprint()
    } catch (cause) {
      if (!(cause instanceof StackLinkReadError)) throw cause
      debug('Error reading the local Blueprint Stack link', cause)
      throw new MissingOrganizationError(`${cause.message} Or pass \`--organization <id>\`.`)
    }
    if (link && 'incompleteLink' in link) {
      throw new MissingOrganizationError(
        `${describeStackLinkProblem(link, process.cwd())} Or pass \`--organization <id>\`.`,
      )
    }
    if (link?.scopeType === 'organization') return link.scopeId
    if (allowConfiguredOrganizationFallback && configuredOrganizationId) {
      return configuredOrganizationId
    }
  } else {
    if (configuredOrganizationId) return configuredOrganizationId
    if (!unattended) return promptForOrganization()
  }

  throw new MissingOrganizationError(
    'Organization ID is required. Provide it with the --organization flag.',
  )
}
