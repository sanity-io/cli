import {existsSync} from 'node:fs'
import {realpath, stat} from 'node:fs/promises'
import {dirname, join} from 'node:path'

import {promisifyWorker} from '@sanity/cli-core'
import {findPathForFiles, getCliConfig} from '@sanity/cli-core/config'
import {getCliExecutionContext} from '@sanity/cli-core/executionContext'

import {getCheckoutManifest, readCheckoutStackLink} from '../../util/checkoutBlueprint.js'

const CLI_CONFIG_FILES = ['sanity.cli.ts', 'sanity.cli.js']

export interface BlueprintContentTarget {
  name: string
  type: 'sanity.project' | 'sanity.project.dataset'

  project?: string
}

export async function findLocalTargetSource(cwd?: string) {
  if (getCliExecutionContext()) return

  let directory = await resolveDirectory(cwd)
  while (true) {
    const checkout = readCheckoutStackLink(directory)
    const cli = await readCliDefaults(directory)
    const path = getCheckoutManifest({directory})
    if (cli || checkout || path) {
      const hasContentTargets =
        path && cli ? (await readBlueprintContentTargets(path)).length > 0 : undefined
      const blueprint = path ? {hasContentTargets, path} : undefined
      return {blueprint, checkout, cli}
    }

    const parent = dirname(directory)
    // A Git worktree or submodule can have a .git file instead of a directory.
    if (parent === directory || existsSync(join(directory, '.git'))) return
    directory = parent
  }
}

async function resolveDirectory(cwd = process.cwd()): Promise<string> {
  try {
    const directory = await realpath(cwd)
    if (!(await stat(directory)).isDirectory()) throw new Error('Expected a directory')
    return directory
  } catch (cause) {
    throw new Error(`Cannot read the execution directory \`${cwd}\`. Use an existing directory.`, {
      cause,
    })
  }
}

async function readCliDefaults(directory: string) {
  const paths = await findPathForFiles(directory, CLI_CONFIG_FILES)
  const path = paths.find((configPath) => configPath.exists)?.path
  if (!path) return

  let config: Awaited<ReturnType<typeof getCliConfig>>
  try {
    config = await getCliConfig(directory)
  } catch (cause) {
    throw new Error(
      `Cannot load the CLI config in \`${directory}\`. Check \`sanity.cli.ts\` or \`sanity.cli.js\`.`,
      {cause},
    )
  }
  const {dataset, projectId} = config.api ?? {}
  if (projectId?.trim()) return {dataset, path, projectId}
  if (dataset !== undefined) {
    throw new Error(
      `The dataset in \`${path}\` needs a project ID. Set \`api.projectId\` or remove \`api.dataset\`.`,
    )
  }
}

export async function readBlueprintContentTargets(path: string): Promise<BlueprintContentTarget[]> {
  const timeout = 10_000
  try {
    return await promisifyWorker<BlueprintContentTarget[]>(
      new URL('inspectBlueprint.worker.js', import.meta.url),
      {stderr: true, stdout: true, terminateOnSettle: false, timeout, workerData: path},
    )
  } catch (cause) {
    if (cause instanceof Error && cause.message === `Worker timed out after ${timeout}ms`) {
      throw new Error(
        `Timed out after ${timeout / 1000} seconds while inspecting the Blueprint at \`${path}\`.`,
        {cause},
      )
    }
    throw new Error(`Cannot load the Blueprint at \`${path}\`. Check the Blueprint file.`, {cause})
  }
}
