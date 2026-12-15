import {dirname} from 'node:path'

import {ProjectRootNotFoundError} from '../errors/ProjectRootNotFoundError.js'
import {getCliExecutionContext} from '../executionContext.js'
import {findAppConfigPath} from './util/findAppConfigPath.js'
import {tryFindStudioConfigPath} from './util/findStudioConfigPath.js'
import {
  type ProjectRootResult,
  recursivelyResolveProjectRoot,
} from './util/recursivelyResolveProjectRoot.js'

/**
 * Resolve project root directory and type.
 *
 * Project root is the nearest directory, walking up from `cwd`, that is either:
 * - `studio` - A pre-blueprints Sanity studio root (containing `sanity.config.(ts|js)`)
 * - `app` - A Sanity app root (containing `sanity.cli.(ts|js)`, but no `sanity.config.(ts|js)`)
 *
 * If a Sanity Studio v2/v1 root is found (containing `sanity.json` with `root: true`),
 * an error is thrown, as v2/v1 is no longer supported.
 *
 * @internal
 */
export async function findProjectRoot(cwd: string): Promise<ProjectRootResult> {
  // Programmatic invocations (execution context active) must never resolve
  // project context from the host's filesystem: walking up from the host
  // process's cwd could pick up an unrelated Sanity project, and resolving the
  // CLI config from it would even execute that project's `sanity.cli.ts`.
  // Callers must provide explicit flags (e.g. `--project`) instead.
  if (getCliExecutionContext()) {
    throw new ProjectRootNotFoundError(
      'Project root resolution from the filesystem is disabled for programmatic invocations',
    )
  }

  try {
    const projectRoot = await recursivelyResolveProjectRoot(cwd, findProjectRootInDirectory)
    if (projectRoot) {
      return projectRoot
    }

    // If nothing is found throw a specific error
    throw new ProjectRootNotFoundError('No project root found')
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
 * @returns A promise that resolves to the project root if one is found, `undefined` otherwise
 * @internal
 */
async function findProjectRootInDirectory(
  directory: string,
): Promise<ProjectRootResult | undefined> {
  // Studios keep `sanity.cli.*` next to `sanity.config.*`, so the studio config
  // must win when both are in the same directory.
  const studioConfigPath = await tryFindStudioConfigPath(directory)
  if (studioConfigPath) {
    return {directory: dirname(studioConfigPath), path: studioConfigPath, type: 'studio'}
  }

  const appConfigPath = await findAppConfigPath(directory)
  if (appConfigPath) {
    return {directory: dirname(appConfigPath), path: appConfigPath, type: 'app'}
  }

  return undefined
}
