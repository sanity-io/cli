import {existsSync, realpathSync} from 'node:fs'
import {dirname, isAbsolute, join, relative, resolve, sep} from 'node:path'

import {
  BLUEPRINT_FILE_NAMES,
  readStackConfigFile,
  type ScopeType,
  STACK_CONFIG_DIR,
  STACK_CONFIG_FILE,
} from '@sanity/blueprints/resolve'
import {getCliExecutionContext} from '@sanity/cli-core/executionContext'

import {StackLinkReadError} from './stackLinkError.js'

export interface CheckoutStack {
  directory: string
  scopeId: string
  scopeType: ScopeType
  stackId: string
}

export interface IncompleteStackLink {
  directory: string
  incompleteLink: true
  missing: Array<'scope' | 'stackId'>
}

export function getCheckoutBlueprint(
  cwd?: string,
): CheckoutStack | IncompleteStackLink | undefined {
  const checkout = inspectCheckoutBlueprint(cwd)
  if (!checkout || 'unlinked' in checkout) return
  if ('error' in checkout) throw new StackLinkReadError(checkout, cwd ?? process.cwd())
  return checkout
}

type CheckoutBlueprintDiagnostic =
  | CheckoutStack
  | IncompleteStackLink
  | {directory: string; error: unknown}
  | {directory: string; unlinked: true}

export function inspectCheckoutBlueprint(cwd?: string): CheckoutBlueprintDiagnostic | undefined {
  if (getCliExecutionContext()) return

  const {directories, root} = getCheckoutScope(cwd ?? process.cwd())
  for (const directory of directories) {
    let link: ReturnType<typeof readStackConfigFile>
    const config = inspectStackConfig(directory, root)
    if (config && !config.realPath) return {directory, unlinked: true}
    if (config) {
      try {
        link = readStackConfigFile(directory)
      } catch (error) {
        return {directory, error}
      }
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

    if (link) {
      const missing: IncompleteStackLink['missing'] = []
      if (!link.stackId) missing.push('stackId')
      if (!link.projectId && !link.organizationId) missing.push('scope')
      return {directory, incompleteLink: true, missing}
    }

    // An unlinked Blueprint must not inherit a parent's Stack.
    if (findBlueprintManifest(directory, root)) return {directory, unlinked: true}
  }
}

/** Checks for a parent Blueprint beyond a non-Git project boundary without loading it. */
export function hasBlueprintConfigOutsideProject(cwd: string): boolean {
  if (getCliExecutionContext()) return false

  const {directories, parentDirectories} = checkoutDirectories(cwd)
  return (
    parentDirectories.length > 0 &&
    !directories.some((directory) => hasBlueprintMarker(directory)) &&
    parentDirectories.some((directory) => hasBlueprintMarker(directory))
  )
}

export function hasBlueprintConfig(cwd?: string): boolean {
  if (getCliExecutionContext()) return false

  const {directories, root} = getCheckoutScope(cwd ?? process.cwd())
  for (const directory of directories) {
    const manifest = findBlueprintManifest(directory, root)
    const config = inspectStackConfig(directory, root)
    if (manifest || config) return Boolean(manifest?.realPath || config?.realPath)
  }
  return false
}

interface CheckoutBlueprintFile {
  path: string
  realPath: string
}

/**
 * The nearest Blueprint file within the Git checkout or local project containing `cwd`.
 * Named Studio selection can use the declaring Blueprint directory as the project root.
 */
export function findCheckoutBlueprintFile(
  cwd?: string,
  projectRoot?: string,
): CheckoutBlueprintFile | undefined {
  if (getCliExecutionContext()) return

  const workDir = cwd ?? process.cwd()
  if (projectRoot !== undefined && !isWithin(projectRoot, workDir)) return

  const {directories, root} = getCheckoutScope(workDir, projectRoot)
  if (projectRoot !== undefined) {
    const realWorkDir = tryRealPath(workDir)
    if (!root || !realWorkDir || !isWithin(root, realWorkDir)) return
  }
  for (const directory of directories) {
    const manifest = findBlueprintManifest(directory, root)
    if (manifest) {
      if (manifest.realPath) return {path: manifest.path, realPath: manifest.realPath}
      return
    }
    const config = inspectStackConfig(directory, root)
    if (config && !config.realPath) return
  }
}

function findBlueprintManifest(directory: string, root: string | undefined) {
  for (const name of BLUEPRINT_FILE_NAMES) {
    const candidate = inspectCheckoutFile(join(directory, name), root)
    if (candidate) return candidate
  }
}

function inspectStackConfig(directory: string, root: string | undefined) {
  return inspectCheckoutFile(join(directory, STACK_CONFIG_DIR, STACK_CONFIG_FILE), root)
}

function inspectCheckoutFile(path: string, root: string | undefined) {
  if (!existsSync(path)) return
  const realPath = tryRealPath(path)
  if (!root || !realPath || !isWithin(root, realPath)) {
    return {path, realPath: undefined}
  }
  return {path, realPath}
}

function isWithin(root: string, path: string): boolean {
  const relativePath = relative(root, path)
  return relativePath !== '..' && !relativePath.startsWith(`..${sep}`) && !isAbsolute(relativePath)
}

function tryRealPath(path: string): string | undefined {
  try {
    return realpathSync(path)
  } catch {
    return undefined
  }
}

const projectMarkers = ['package.json', 'sanity.cli.ts', 'sanity.cli.js']

function getCheckoutScope(cwd: string, projectRoot?: string) {
  const {directories} = checkoutDirectories(cwd, projectRoot)
  return {directories, root: tryRealPath(directories.at(-1) ?? cwd)}
}

function checkoutDirectories(cwd: string, projectRoot?: string) {
  const start = resolve(cwd)
  const directories: string[] = []
  let projectDepth: number | undefined
  for (let directory = start; ; directory = dirname(directory)) {
    directories.push(directory)
    if (existsSync(join(directory, '.git'))) return {directories, parentDirectories: []}
    const parent = dirname(directory)
    if (directory === parent) break
    if (projectDepth === undefined) {
      const isProjectRoot =
        projectRoot === undefined ? hasProjectMarker(directory) : directory === projectRoot
      if (isProjectRoot) projectDepth = directories.length
    }
  }

  // Without a repository, only search as far as the nearest identifiable project root.
  const depth = projectDepth ?? 1
  return {directories: directories.slice(0, depth), parentDirectories: directories.slice(depth)}
}

function hasProjectMarker(directory: string): boolean {
  return (
    projectMarkers.some((name) => existsSync(join(directory, name))) ||
    hasBlueprintMarker(directory)
  )
}

function hasBlueprintMarker(directory: string): boolean {
  return (
    BLUEPRINT_FILE_NAMES.some((name) => existsSync(join(directory, name))) ||
    existsSync(join(directory, STACK_CONFIG_DIR, STACK_CONFIG_FILE))
  )
}
