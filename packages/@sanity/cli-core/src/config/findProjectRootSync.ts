import {dirname, resolve} from 'node:path'

import {ProjectRootNotFoundError} from '../errors/ProjectRootNotFoundError.js'
import {getCliExecutionContext} from '../executionContext.js'
import {findAppConfigPathSync, findStudioConfigPathSync} from './util/configPathsSync.js'
import {ProjectRootResult} from './util/recursivelyResolveProjectRoot.js'

/**
 * Walks up from the given directory and returns the first project root found (synchronous version).
 *
 * @param basePath - The base path to start searching from
 * @param iterations - Current iteration count, passed internally to prevent infinite recursion
 * @returns An object if a project root is found, false otherwise
 * @internal
 */
function recursivelyResolveProjectRootSync(
  basePath: string,
  iterations = 0,
): false | ProjectRootResult {
  const projectRoot = findProjectRootInDirectorySync(basePath)

  if (projectRoot) {
    return projectRoot
  }

  const parentDir = resolve(basePath, '..')
  if (parentDir === basePath || iterations > 50) {
    // Reached root (or max depth), give up
    return false
  }

  return recursivelyResolveProjectRootSync(parentDir, iterations + 1)
}

/**
 * Resolve project root directory and type synchronously.
 *
 * Project root is the nearest directory, walking up from `cwd`, that is either:
 * - `studio` - A pre-blueprints Sanity studio root (containing `sanity.config.(ts|js)`)
 * - `app` - A Sanity app root (containing `sanity.cli.(ts|js)`, but no `sanity.config.(ts|js)`)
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
    const projectRoot = recursivelyResolveProjectRootSync(cwd)
    if (projectRoot) {
      return projectRoot
    }

    // If nothing is found throw a specific error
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
