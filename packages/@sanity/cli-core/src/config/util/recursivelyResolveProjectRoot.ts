import {resolve} from 'node:path'

/**
 * Result of finding a project configuration
 *
 * @public
 */
export interface ProjectRootResult {
  directory: string
  /**
   * Path to the project configuration file, if found.
   */
  path: string
  /**
   * Type of project root.
   */
  type: 'app' | 'studio'
}

/**
 * Walks up from the given directory and returns the first project root found.
 *
 * @param basePath - The base path to start searching from
 * @param findProjectRootInDirectory - Function that looks for a project root in a single directory
 * @param iterations - Current iteration count, passed internally to prevent infinite recursion
 * @returns A promise that resolves to an object if a project root is found, false otherwise
 * @internal
 */
export async function recursivelyResolveProjectRoot(
  basePath: string,
  findProjectRootInDirectory: (path: string) => Promise<ProjectRootResult | null | undefined>,
  iterations = 0,
): Promise<false | ProjectRootResult> {
  const projectRoot = await findProjectRootInDirectory(basePath)

  if (projectRoot) {
    return projectRoot
  }

  const parentDir = resolve(basePath, '..')
  if (parentDir === basePath || iterations > 50) {
    // Reached root (or max depth), give up
    return false
  }

  return recursivelyResolveProjectRoot(parentDir, findProjectRootInDirectory, iterations + 1)
}
