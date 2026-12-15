import {dirname} from 'node:path'

import {
  type CliConfig,
  findProjectRoot,
  getCliConfig,
  isProjectRootNotFoundError,
  type ProjectRootResult,
} from '@sanity/cli-core'

export function isBuildCommand(id: string | undefined): boolean {
  return id === 'build' || id === 'deploy'
}

export async function resolveBuildProjectRoot(
  nearestRoot: ProjectRootResult,
  loadCliConfig: (directory: string) => Promise<CliConfig> = getCliConfig,
): Promise<ProjectRootResult> {
  let root = nearestRoot
  while (root.type === 'app') {
    const config = await loadCliConfig(root.directory)
    if (config.app) return root

    const parent = dirname(root.directory)
    if (parent === root.directory) return nearestRoot

    try {
      root = await findProjectRoot(parent)
    } catch (error) {
      if (isProjectRootNotFoundError(error)) return nearestRoot
      throw error
    }
  }

  return root
}
