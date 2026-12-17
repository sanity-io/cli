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

export function getCheckoutBlueprint(
  cwd?: string,
): CheckoutStack | {incompleteLink: true} | undefined {
  const checkout = inspectCheckoutBlueprint(cwd)
  if (!checkout || 'unlinked' in checkout) return
  if ('error' in checkout) throw checkout.error
  if ('incompleteLink' in checkout) return {incompleteLink: true}
  return checkout
}

type CheckoutBlueprintDiagnostic =
  | CheckoutStack
  | {directory: string; error: unknown}
  | {directory: string; incompleteLink: true}
  | {directory: string; unlinked: true}

export function inspectCheckoutBlueprint(cwd?: string): CheckoutBlueprintDiagnostic | undefined {
  if (getCliExecutionContext()) return

  for (const directory of checkoutDirectories(cwd ?? process.cwd())) {
    let link: ReturnType<typeof readStackConfigFile>
    try {
      link = readStackConfigFile(directory)
    } catch (error) {
      return {directory, error}
    }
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

    if (link) return {directory, incompleteLink: true}

    // An unlinked Blueprint must not inherit a parent's Stack.
    if (hasBlueprintManifest(directory)) return {directory, unlinked: true}
  }
}

export function hasBlueprintConfig(cwd?: string): boolean {
  if (getCliExecutionContext()) return false

  for (const directory of checkoutDirectories(cwd ?? process.cwd())) {
    if (
      hasBlueprintManifest(directory) ||
      existsSync(join(directory, STACK_CONFIG_DIR, STACK_CONFIG_FILE))
    ) {
      return true
    }
  }
  return false
}

/**
 * The nearest blueprint file above `cwd`, searching no higher than the git root, like
 * `hasBlueprintConfig`. A file above the repository is never returned.
 */
export function findCheckoutBlueprintFile(cwd = process.cwd()): string | undefined {
  if (getCliExecutionContext()) return undefined

  for (const directory of checkoutDirectories(cwd)) {
    const name = BLUEPRINT_FILE_NAMES.find((candidate) => existsSync(join(directory, candidate)))
    if (name) return join(directory, name)
  }
  return undefined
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
