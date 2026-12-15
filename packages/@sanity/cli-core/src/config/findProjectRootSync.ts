import {dirname, resolve} from 'node:path'

import {ProjectRootNotFoundError} from '../errors/ProjectRootNotFoundError.js'
import {getCliExecutionContext} from '../executionContext.js'
import {getCliConfigSync} from './cli/getCliConfigSync.js'
import {findAppConfigPathSync, findStudioConfigPathSync} from './util/configPathsSync.js'
import {ProjectRootResult} from './util/recursivelyResolveProjectRoot.js'

/**
 * Walks up from the given directory and returns the first project root found (synchronous version).
 *
 * @param basePath - The base path to start searching from
 * @param findRootInDirectory - Function that looks for a project root in a single directory
 * @param iterations - Current iteration count, passed internally to prevent infinite recursion
 * @returns An object if a project root is found, false otherwise
 * @internal
 */
function recursivelyResolveProjectRootSync(
  basePath: string,
  findRootInDirectory: (directory: string) => ProjectRootResult | null | undefined,
  iterations = 0,
): false | ProjectRootResult {
  const projectRoot = findRootInDirectory(basePath)

  if (projectRoot) {
    return projectRoot
  }

  const parentDir = resolve(basePath, '..')
  if (parentDir === basePath || iterations > 50) {
    // Reached root (or max depth), give up
    return false
  }

  return recursivelyResolveProjectRootSync(parentDir, findRootInDirectory, iterations + 1)
}

/**
 * Resolve project root directory and type synchronously.
 *
 * Walks up from `cwd` to the nearest Studio config or CLI config with an `app`
 * field. If neither exists, use the nearest CLI config for standalone CLI projects.
 *
 * If a Sanity Studio v2/v1 root is found (containing `sanity.json` with `root: true`),
 * an error is thrown, as v2/v1 is no longer supported.
 *
 * @param cwd - Current working directory to start searching from
 * @returns Project root result
 * @internal
 */
export function findProjectRootSync(cwd: string): ProjectRootResult {
  // See the matching guard in findProjectRoot: programmatic invocations must
  // never resolve project context from the host's filesystem.
  if (getCliExecutionContext()) {
    throw new ProjectRootNotFoundError(
      'Project root resolution from the filesystem is disabled for programmatic invocations',
    )
  }

  try {
    let nearestCliRoot: ProjectRootResult | undefined
    const projectRoot = recursivelyResolveProjectRootSync(cwd, (directory) => {
      const root = findProjectRootInDirectorySync(directory)
      if (!root || root.type === 'studio') return root

      nearestCliRoot ??= root
      try {
        return getCliConfigSync(directory).app ? root : null
      } catch {
        // A failed config load cannot establish a different project.
        return nearestCliRoot
      }
    })
    if (projectRoot) return projectRoot
    if (nearestCliRoot) return nearestCliRoot
    throw new ProjectRootNotFoundError(`No project root found in ${cwd}`)
  } catch (err: unknown) {
    if (err instanceof ProjectRootNotFoundError) {
      throw err
    }
    const message = err instanceof Error ? err.message : `${err}`
    throw new Error(`Error occurred trying to resolve project root:\n${message}`, {cause: err})
  }
}

/**
 * Looks for a studio or app project root in a single directory, without walking up.
 * Throws if a Sanity v2 studio root or multiple config files of the same kind are found.
 *
 * @param directory - The directory to look in
 * @returns The project root if one is found, `undefined` otherwise
 * @internal
 */
function findProjectRootInDirectorySync(directory: string): ProjectRootResult | undefined {
  // Studios keep `sanity.cli.*` next to `sanity.config.*`, so the studio config
  // must win when both are in the same directory.
  const studioConfigPath = findStudioConfigPathSync(directory)
  if (studioConfigPath) {
    return {directory: dirname(studioConfigPath), path: studioConfigPath, type: 'studio'}
  }

  const appConfigPath = findAppConfigPathSync(directory)
  if (appConfigPath) {
    return {directory: dirname(appConfigPath), path: appConfigPath, type: 'app'}
  }

  return undefined
}
