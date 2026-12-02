import {existsSync, lstatSync, readFileSync} from 'node:fs'
import {dirname, join, resolve} from 'node:path'

import {
  BLUEPRINT_FILE_NAMES,
  type ScopeType,
  STACK_CONFIG_DIR,
  STACK_CONFIG_FILE,
} from '@sanity/blueprints/resolve'
import {getCliExecutionContext} from '@sanity/cli-core/executionContext'

export interface CheckoutStack {
  directory: string
  scopeId: string
  scopeType: ScopeType
  stackId: string
}

export function getCheckoutBlueprint(cwd = process.cwd()): CheckoutStack | undefined {
  if (getCliExecutionContext()) return

  let directory = resolve(cwd)
  while (true) {
    const link = readCheckoutStackLink(directory)
    if (link) return link

    const parent = dirname(directory)
    // An unlinked Blueprint or nested checkout must not inherit a parent's Stack.
    if (
      directory === parent ||
      existsSync(join(directory, '.git')) ||
      BLUEPRINT_FILE_NAMES.some((name) => existsSync(join(directory, name)))
    ) {
      return
    }
    directory = parent
  }
}

export function getCheckoutManifest({
  directory,
}: Pick<CheckoutStack, 'directory'>): string | undefined {
  return BLUEPRINT_FILE_NAMES.map((name) => join(directory, name)).find((path) => existsSync(path))
}

export function getStackLinkPath(directory: string): string {
  return join(directory, STACK_CONFIG_DIR, STACK_CONFIG_FILE)
}

export function readCheckoutStackLink(directory: string): CheckoutStack | undefined {
  const path = getStackLinkPath(directory)
  let link: unknown
  try {
    if (!lstatSync(path, {throwIfNoEntry: false})) return
    link = JSON.parse(readFileSync(path, 'utf8'))
  } catch (cause) {
    throw new Error(
      `Cannot read the Blueprint Stack link at \`${path}\`. Check that the file is readable and contains valid JSON.`,
      {cause},
    )
  }

  const {organizationId, projectId, stackId} =
    link && typeof link === 'object' ? (link as Record<string, unknown>) : {}
  const stack = typeof stackId === 'string' ? stackId.trim() : undefined
  const project = typeof projectId === 'string' ? projectId.trim() : undefined
  const organization = typeof organizationId === 'string' ? organizationId.trim() : undefined
  if (stack && project) {
    return {directory, scopeId: project, scopeType: 'project', stackId: stack}
  }
  if (stack && organization) {
    return {directory, scopeId: organization, scopeType: 'organization', stackId: stack}
  }
  const missing = [
    !stack && '`stackId`',
    !project && !organization && '`projectId` or `organizationId`',
  ]
    .filter(Boolean)
    .join(' and ')
  throw new Error(
    `The Blueprint Stack link at \`${path}\` is incomplete. Set ${missing} to link an existing Stack.`,
  )
}
