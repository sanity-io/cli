import {CLIError} from '@oclif/core/errors'
import {exitCodes} from '@sanity/cli-core'
import {type CliConfig} from '@sanity/cli-core/config'

import {readDatasetTarget, readProjectTarget} from '../targets/targetEnvironment.js'

export async function resolveClassicDocumentTarget(
  flags: {dataset?: string; project?: string},
  loadCliConfig: () => Promise<CliConfig>,
  getProjectId: () => Promise<string>,
): Promise<{dataset: string; projectId: string}> {
  const project = readProjectTarget(flags.project)
  const dataset = readDatasetTarget(flags.dataset) ?? (await loadCliConfig()).api?.dataset
  const projectId = project ?? (await getProjectId())

  if (!dataset) {
    throw new CLIError(
      'Dataset is required. Pass it with `--dataset <name>` or configure it in `sanity.cli.ts`.',
      {exit: exitCodes.USAGE_ERROR},
    )
  }
  return {dataset, projectId}
}
