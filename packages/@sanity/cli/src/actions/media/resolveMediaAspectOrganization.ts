import {CLIError} from '@oclif/core/errors'
import {exitCodes} from '@sanity/cli-core'

import {resolveOrganizationId} from '../context/resolveOrganizationId.js'
import {resolveBlueprintMode} from '../targets/blueprintMode.js'

export async function resolveMediaAspectOrganization({
  blueprints,
  configuredOrganizationId,
  flagOrganizationId,
  unattended,
}: {
  blueprints: boolean | undefined
  configuredOrganizationId: string
  flagOrganizationId: string | undefined
  unattended: boolean
}): Promise<string> {
  const organizationId = await resolveOrganizationId({
    allowConfiguredOrganizationFallback: true,
    configuredOrganizationId,
    flagOrganizationId,
    mode: resolveBlueprintMode(blueprints),
    unattended,
  })
  if (!flagOrganizationId && organizationId !== configuredOrganizationId) {
    throw new CLIError(
      'The Blueprint Stack and Media Library config target different organizations. Pass `--organization` to select the Media Library organization.',
      {exit: exitCodes.USAGE_ERROR},
    )
  }
  return organizationId
}
