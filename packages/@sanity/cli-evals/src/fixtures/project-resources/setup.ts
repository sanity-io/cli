import {createClient} from '@sanity/client'

import {type EvalProjectConfig, readStackId} from '../../config.js'
import {type EvalContext} from '../../run.js'
import {prepareEvalWorkspace, readStackDatasets} from '../workspace.js'

export function projectResourceClient(
  {apiUrl, projectId, token}: EvalProjectConfig,
  apiVersion: string,
  useProjectHostname = true,
) {
  return createClient({
    apiHost: apiUrl.origin,
    apiVersion,
    projectId,
    timeout: 15_000,
    token,
    useCdn: false,
    useProjectHostname,
  })
}

export async function preparePreviewWorkspace(context: EvalContext) {
  const {project} = context
  const datasets = projectResourceClient(project, '2025-09-16')
  const stackId = readStackId('SANITY_CLI_EVAL_RESOURCE_STACK_ID')
  const resources = await readStackDatasets(datasets, project.projectId, stackId)
  const preview = resources.find(({name}) => name === 'preview')
  const [projectId, name, extra] = preview?.externalId?.split(':') ?? []
  if (projectId !== project.projectId || !name || extra !== undefined) {
    throw new Error(`${stackId} needs a deployed preview dataset in the eval project.`)
  }
  const dataset = (await datasets.datasets.list()).find((entry) => entry.name === name)
  if (!dataset) throw new Error(`Preview dataset ${name} no longer exists in the eval project.`)
  const cwd = await prepareEvalWorkspace(context, stackId, {
    cwd: 'studio',
    dataset: name,
    resources: [{datasetName: name, name: 'preview', type: 'sanity.project.dataset'}],
  })
  return {cwd, dataset, datasets}
}

export async function deleteIfPresent(request: () => Promise<unknown>) {
  try {
    await request()
  } catch (error) {
    if (
      !error ||
      typeof error !== 'object' ||
      !('statusCode' in error) ||
      error.statusCode !== 404
    ) {
      throw error
    }
  }
}
