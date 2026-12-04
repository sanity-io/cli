import {existsSync} from 'node:fs'
import {dirname, join, resolve} from 'node:path'

import {
  BLUEPRINT_FILE_NAMES,
  readStackConfigFile,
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

  for (const directory of checkoutDirectories(cwd)) {
    const link = readStackConfigFile(directory)
    if (link?.stackId && link.projectId) {
      return {directory, scopeId: link.projectId, scopeType: 'project', stackId: link.stackId}
    }
    if (link?.stackId && link.organizationId) {
      return {
        directory,
        scopeId: link.organizationId,
        scopeType: 'organization',
        stackId: link.stackId,
      }
    }

    // An unlinked Blueprint must not inherit a parent's Stack.
    if (link || hasBlueprintManifest(directory)) return
  }
}

export function hasBlueprintConfig(cwd = process.cwd()): boolean {
  if (getCliExecutionContext()) return false

  for (const directory of checkoutDirectories(cwd)) {
    if (
      hasBlueprintManifest(directory) ||
      existsSync(join(directory, STACK_CONFIG_DIR, STACK_CONFIG_FILE))
    ) {
      return true
    }
  }
  return false
}

export function getCheckoutManifest({directory}: CheckoutStack): string | undefined {
  return BLUEPRINT_FILE_NAMES.map((name) => join(directory, name)).find((path) => existsSync(path))
}

function hasBlueprintManifest(directory: string): boolean {
  return BLUEPRINT_FILE_NAMES.some((name) => existsSync(join(directory, name)))
}

function* checkoutDirectories(cwd: string) {
  let directory = resolve(cwd)
  while (true) {
    yield directory
    const parent = dirname(directory)
    if (directory === parent || existsSync(join(directory, '.git'))) return
    directory = parent
  }
}
