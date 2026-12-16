import {dirname} from 'node:path'

import {ProjectRootNotFoundError} from '../errors/ProjectRootNotFoundError.js'
import {getCliExecutionContext} from '../executionContext.js'
import {getCliConfig} from './cli/getCliConfig.js'
import {type CliConfig} from './cli/types/cliConfig.js'
import {findAppConfigPath} from './util/findAppConfigPath.js'
import {tryFindStudioConfigPath} from './util/findStudioConfigPath.js'
import {
  type ProjectRootResult,
  recursivelyResolveProjectRoot,
} from './util/recursivelyResolveProjectRoot.js'

/**
 * Resolve project root directory and type.
 *
 * Walks up from `cwd` to the nearest Studio config or CLI config with an `app`
 * field. If neither exists, use the nearest CLI config for standalone CLI projects.
 *
 * If a Sanity Studio v2/v1 root is found (containing `sanity.json` with `root: true`),
 * an error is thrown, as v2/v1 is no longer supported.
 *
 * @internal
 */
export async function findProjectRoot(
  cwd: string,
  loadCliConfig: (directory: string) => Promise<CliConfig | null> = (directory) =>
    getCliConfig(directory).catch(() => null),
): Promise<ProjectRootResult> {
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
    let nearestCliRoot: ProjectRootResult | undefined
    const projectRoot = await recursivelyResolveProjectRoot(cwd, async (directory) => {
      const root = await findProjectRootInDirectory(directory)
      if (!root || root.type === 'studio') return root

      nearestCliRoot ??= root
      const config = await loadCliConfig(directory)
      // A failed config load cannot establish a different project.
      if (!config) return nearestCliRoot
      if (config.app) return root
      return null
    })
    if (projectRoot) return projectRoot
    if (nearestCliRoot) return nearestCliRoot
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
