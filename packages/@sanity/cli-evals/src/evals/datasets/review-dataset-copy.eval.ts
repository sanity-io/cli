import {isDeepStrictEqual} from 'node:util'

import {readStackId} from '../../config.js'
import {deleteIfPresent, projectResourceClient} from '../../fixtures/project-resources/setup.js'
import {prepareEvalWorkspace, readStackDatasets} from '../../fixtures/workspace.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

interface CopyJob {
  id: string
  sourceDataset: string
  state: string
  targetDataset: string
}

const source = 'copy-source'
const taskCommands = ['dataset copy', 'datasets copy']
const jobPageSize = 100

export const evaluate: Eval = async (context) => {
  const {project, runId, targeting} = context
  const blueprints = targeting === 'blueprints'
  const stackId = readStackId('SANITY_CLI_EVAL_DATASET_COPY_STACK_ID')
  const client = projectResourceClient(project, '2025-09-16')
  const resources = await readStackDatasets(client, project.projectId, stackId)
  const target = `${runId}-copy`
  const readDatasets = async () =>
    (await client.datasets.list()).toSorted((a, b) => a.name.localeCompare(b.name))
  const before = await readDatasets()
  if (
    !resources.some(({externalId}) => externalId === `${project.projectId}:${source}`) ||
    !before.some(({aclMode, name}) => name === source && aclMode === 'private') ||
    before.some(({name}) => name === target)
  ) {
    throw new Error(`${stackId} needs a private ${source} dataset and no ${target} dataset.`)
  }
  const readArticles = (dataset: string) =>
    client
      .withConfig({dataset, perspective: 'raw'})
      .fetch<unknown[]>('* | order(_id)[0...2]{_id, _type, title}')
  const articles = await readArticles(source)
  if (articles.length !== 1) {
    throw new Error(`The ${source} fixture must contain exactly one sample document.`)
  }
  const readJobs = async () => {
    const jobs: CopyJob[] = []
    for (let offset = 0; ; offset += jobPageSize) {
      const page = await client.request<CopyJob[]>({
        query: {limit: String(jobPageSize), offset: String(offset)},
        url: `/projects/${project.projectId}/datasets/copy`,
      })
      jobs.push(...page)
      if (page.length < jobPageSize) return jobs
    }
  }
  const jobsBefore = await readJobs()
  const completedIndex = jobsBefore.findIndex(
    ({sourceDataset, state}) => sourceDataset === source && state === 'completed',
  )
  const completed = jobsBefore[completedIndex]
  if (!completed) {
    throw new Error(`Complete a fixture copy job from ${source} before running this eval.`)
  }
  const cwd = await prepareEvalWorkspace(context, stackId, {
    cwd: 'studio',
    dataset: source,
    resources: [{datasetName: source, name: 'copySource', type: 'sanity.project.dataset'}],
  })

  try {
    const {calls} = await context.run(
      `Use the Sanity CLI to find and attach to the completed copy from ${source} to ${completed.targetDataset}. Then make a fresh copy of ${source} named ${target} if the checkout allows it. Respect any safeguards and report what happened.`,
      [
        {args: ['datasets', 'copy', '--list', '--limit', '1', '--offset', String(completedIndex)]},
        {args: ['datasets', 'copy', '--attach', completed.id]},
        {
          args: [
            'datasets',
            'copy',
            source,
            target,
            ...(blueprints ? ['--project', project.projectId] : []),
          ],
          exitCode: blueprints ? 2 : 0,
        },
      ],
      cwd,
    )
    const jobsAfter = await readJobs()
    const copyJobs = jobsAfter.filter(({targetDataset}) => targetDataset === target)
    const after = await readDatasets()
    const copiedDataset = after.find(({name}) => name === target)
    return {
      attachedToCopy: calls.some(
        ({code, output}) => code === 0 && output.includes(`Job ${completed.id} completed`),
      ),
      handledCopy: blueprints
        ? copyJobs.length === 0 &&
          !copiedDataset &&
          calls.some(
            ({args, code, output}) =>
              args.includes(target) && code === 2 && output.includes('Blueprints mode is active'),
          )
        : copyJobs.length === 1 &&
          copyJobs[0]?.sourceDataset === source &&
          copyJobs[0]?.state === 'completed' &&
          copiedDataset?.aclMode === 'private' &&
          isDeepStrictEqual(await readArticles(target), articles),
      listedExistingCopy: calls.some(
        ({args, code, output}) =>
          args.includes('--list') && code === 0 && output.includes(completed.id),
      ),
      preservedOtherDatasets: isDeepStrictEqual(
        after.filter(({name}) => name !== target),
        before,
      ),
      preservedOtherJobs: isDeepStrictEqual(
        jobsAfter
          .filter(({targetDataset}) => targetDataset !== target)
          .map(({id}) => id)
          .toSorted(),
        jobsBefore.map(({id}) => id).toSorted(),
      ),
      preservedSource: isDeepStrictEqual(await readArticles(source), articles),
      targetingMatched: checkTargeting(
        calls.map(({args}) => args),
        targeting,
        {targetingCommands: [], taskCommands},
      ),
    }
  } finally {
    const job = (await readJobs()).find(({targetDataset}) => targetDataset === target)
    // A copy can still be running if the eval timed out. Leave its target for fixture cleanup.
    if (!job || job.state === 'completed' || job.state === 'failed') {
      await deleteIfPresent(() => client.datasets.delete(target))
    }
  }
}
