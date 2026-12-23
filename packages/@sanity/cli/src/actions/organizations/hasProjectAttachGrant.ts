import {subdebug} from '@sanity/cli-core'

import {hasOrganizationPermission} from '../../services/organizations.js'

const debug = subdebug('organizations')

export async function hasProjectAttachGrant(orgId: string) {
  try {
    return await hasOrganizationPermission(orgId, 'sanity.organization.projects.attach')
  } catch (err) {
    if (typeof err === 'object' && err !== null && 'statusCode' in err && err.statusCode === 401) {
      debug('No access to organization %s (401)', orgId)
      return false
    }
    debug(
      'Error checking grants for organization %s: %s',
      orgId,
      err instanceof Error ? err.message : err,
    )
    return false
  }
}
