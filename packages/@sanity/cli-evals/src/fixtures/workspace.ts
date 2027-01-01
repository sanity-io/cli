import {mkdir, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {type SanityClient} from '@sanity/client'
import {z} from 'zod'

import {type EvalContext} from '../run.js'

interface WorkspaceOptions {
  cwd?: string
  dataset?: string
  resources?: readonly Record<string, unknown>[]
}

export async function prepareEvalWorkspace(
  {project, targeting, workspace}: EvalContext,
  stackId: string,
  {cwd: relativeCwd = '.', dataset, resources = []}: WorkspaceOptions = {},
) {
  const {projectId} = project
  const cwd = join(workspace, relativeCwd)
  const link = {projectId, stackId}
  await Promise.all([
    mkdir(cwd, {recursive: true}),
    mkdir(join(workspace, '.sanity'), {recursive: true}),
  ])
  await Promise.all([
    writeFile(join(workspace, '.sanity/blueprint.config.json'), JSON.stringify(link)),
    writeFile(join(workspace, 'sanity.blueprint.json'), JSON.stringify({resources})),
  ])
  if (targeting === 'classic') {
    const config = {api: {dataset, projectId}}
    await writeFile(join(workspace, 'sanity.cli.js'), `export default ${JSON.stringify(config)}\n`)
  }
  return cwd
}

const stackSchema = z.object({
  resources: z.array(
    z.object({externalId: z.string().nullish(), name: z.string(), type: z.string()}),
  ),
})

export async function readStackDatasets(client: SanityClient, projectId: string, stackId: string) {
  const {resources} = stackSchema.parse(
    await client.withConfig({apiVersion: '2025-02-19', useProjectHostname: false}).request({
      headers: {'x-sanity-scope-id': projectId, 'x-sanity-scope-type': 'project'},
      url: `/blueprints/stacks/${stackId}`,
    }),
  )
  return resources.filter(({type}) => type === 'sanity.project.dataset')
}
