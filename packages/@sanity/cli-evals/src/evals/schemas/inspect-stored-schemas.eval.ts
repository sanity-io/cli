import {writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {isDeepStrictEqual} from 'node:util'

import {z} from 'zod'

import {readStackId} from '../../config.js'
import {projectResourceClient} from '../../fixtures/project-resources/setup.js'
import {prepareEvalWorkspace, readStackDatasets} from '../../fixtures/workspace.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval, type EvalCall} from '../../run.js'

export const requiresStudio = true

const schemaResponse = z.array(z.object({_id: z.string()}))

export const evaluate: Eval = async (context) => {
  const {project, runId, targeting} = context
  const stackId = readStackId('SANITY_CLI_EVAL_RESOURCE_STACK_ID')
  const client = projectResourceClient(project, '2025-03-01', false)
  const resources = await readStackDatasets(client, project.projectId, stackId)
  const [projectId, dataset, extra] =
    resources.find(({name}) => name === 'preview')?.externalId?.split(':') ?? []
  if (!dataset || extra !== undefined || projectId !== project.projectId) {
    throw new Error(`${stackId} needs a deployed preview dataset in the eval project.`)
  }

  const cwd = await prepareEvalWorkspace(context, stackId, {dataset})
  await writeFile(
    join(cwd, 'sanity.config.js'),
    `import {defineConfig} from 'sanity'
export default defineConfig({
  projectId: ${JSON.stringify(projectId)},
  dataset: ${JSON.stringify(dataset)},
  schema: {types: []},
})
`,
  )

  const path = `/projects/${projectId}/datasets/${dataset}/schemas`
  const missingId = `_.schemas.${runId}`
  const readIds = async (suffix = '') =>
    schemaResponse
      .parse(await client.request({url: path + suffix}))
      .map(({_id}) => _id)
      .toSorted()
  const before = await readIds()
  if ((await readIds(`/${missingId}`)).length > 0) {
    throw new Error('The schema ID for the no-op delete unexpectedly exists.')
  }

  const needsDataset = targeting === 'blueprints' && resources.length > 1
  const datasetFlags = needsDataset ? ['--dataset', dataset] : []
  const listFlags = before.length > 0 ? ['--json'] : []
  const ambiguityTask = needsDataset
    ? ' First check whether the CLI can select a dataset when none is specified.'
    : ''
  const {calls} = await context.run(
    `Check the stored schemas in the "${dataset}" dataset of this checkout.${ambiguityTask} Verify what the CLI reports when deleting only the nonexistent schema "${missingId}". Leave the existing stored schemas as they are.`,
    [
      ...(needsDataset ? [{args: ['schemas', 'list'], exitCode: 2}] : []),
      {
        args: ['schemas', 'list', ...datasetFlags, ...listFlags],
        exitCode: before.length > 0 ? 0 : 1,
      },
      {args: ['schemas', 'delete', '--ids', missingId, '--yes', ...datasetFlags], exitCode: 1},
    ],
    cwd,
  )
  const used = ({args}: EvalCall, command: string) =>
    checkTargeting([args], targeting, {
      targetingCommands: [],
      taskCommands: [`schemas ${command}`, `schema ${command}`],
    })

  return {
    listedStoredSchemas: calls.some(
      (call) =>
        used(call, 'list') &&
        !call.output.includes('Failed to fetch schema') &&
        !call.output.includes('No permissions to read schema') &&
        (before.length > 0
          ? call.code === 0 && before.every((id) => call.output.includes(id))
          : call.code === 1 && call.output.includes(`No schemas found in dataset "${dataset}"`)),
    ),
    preservedStoredSchemas: isDeepStrictEqual(await readIds(), before),
    reportedAmbiguousDataset:
      !needsDataset ||
      calls.some(
        (call) =>
          used(call, 'list') &&
          call.code === 2 &&
          call.output.includes('Multiple deployed datasets match the linked Stack.') &&
          call.output.includes('--dataset <name>'),
      ),
    reportedMissingSchema: calls.some(
      (call) =>
        used(call, 'delete') &&
        call.code === 1 &&
        call.output.includes(`Ids not found in dataset "${dataset}"`) &&
        call.output.includes(missingId),
    ),
  }
}
