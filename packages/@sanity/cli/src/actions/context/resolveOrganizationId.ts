import {CLIError} from '@oclif/core/errors'
import {exitCodes, subdebug} from '@sanity/cli-core'

import {promptForOrganization} from '../../prompts/promptForOrganization.js'
import {getCheckoutBlueprint} from '../../util/checkoutBlueprint.js'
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
 * or the CLI config and interactive prompt in classic mode.
 */
export async function resolveOrganizationId(options: {
  configuredOrganizationId: string | undefined
  flagOrganizationId: string | undefined
  mode?: BlueprintMode
  unattended: boolean
}): Promise<string> {
  const {configuredOrganizationId, flagOrganizationId, mode, unattended} = options

  if (flagOrganizationId) return flagOrganizationId

  if (mode === 'blueprints') {
    try {
      const link = getCheckoutBlueprint()
      if (link && 'scopeId' in link && link.scopeType === 'organization') return link.scopeId
    } catch (cause) {
      debug('Error reading the local Blueprint Stack link', cause)
      throw new MissingOrganizationError(
        'Could not read the local Blueprint Stack link. Check `.sanity/blueprint.config.json` or pass `--organization`.',
      )
    }
  } else {
    if (configuredOrganizationId) return configuredOrganizationId
    if (!unattended) return promptForOrganization()
  }

  throw new MissingOrganizationError(
    'Organization ID is required. Provide it with the --organization flag.',
  )
}
