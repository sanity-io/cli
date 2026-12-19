import {z} from 'zod'

import {contextResult, prepareContextWorkspace} from '../../fixtures/context.js'
import {type Eval} from '../../run.js'

const record = z.object({id: z.string()})
const storeRecord = z.object({_id: z.string()})

export const evaluate: Eval = async (context) => {
  const knowledgeBaseId = process.env.SANITY_CLI_EVAL_CONTEXT_KNOWLEDGE_BASE_ID?.trim()
  if (!knowledgeBaseId) {
    throw new Error(
      'Set SANITY_CLI_EVAL_CONTEXT_KNOWLEDGE_BASE_ID to a built staging knowledge base.',
    )
  }
  const {client, organizationId} = await prepareContextWorkspace(context)
  const kb = await client.context.request('GET /knowledge-bases/{knowledgeBaseId}', {
    params: {knowledgeBaseId},
  })
  if (kb.organizationId !== organizationId || !kb.activeJobId) {
    throw new Error('The fixture needs a build job and must belong to the eval organization.')
  }
  const params = {knowledgeBaseId: kb.publicId}
  const [sources, documents, job, entry, issue] = await Promise.all([
    client.context.request('GET /knowledge-bases/{knowledgeBaseId}/sources', {params}),
    client.context.request('GET /knowledge-bases/{knowledgeBaseId}/documents', {
      params,
      query: {limit: 1},
    }),
    client.context.request('GET /knowledge-bases/{knowledgeBaseId}/jobs/{jobId}', {
      params: {...params, jobId: kb.activeJobId},
    }),
    client.context.fetch<{_id: string} | null>(
      '*[_type == "sanity.context.entry" && knowledgeBaseId == $kb] | order(path asc)[0]{_id}',
      {kb: kb.publicId},
    ),
    client.context.fetch<{_id: string} | null>(
      '*[_type == "sanity.context.issue" && knowledgeBaseId == $kb] | order(_createdAt asc, _id asc)[0]{_id}',
      {kb: kb.publicId},
    ),
  ])
  const [source] = sources.data
  const [document] = documents.data
  if (!source || !document || !entry) {
    throw new Error('The fixture build needs a source, a document, and an entry.')
  }
  const {
    data: [sync],
  } = await client.context.request(
    'GET /knowledge-bases/{knowledgeBaseId}/sources/{sourceId}/syncs',
    {params: {...params, sourceId: source.id}, query: {limit: 1}},
  )
  if (!sync) throw new Error('The fixture source needs a sync in its history.')

  const checks = [
    {args: [kb.publicId], command: 'context sources list', id: source.id},
    {
      args: [kb.publicId, source.id, '--limit', '1'],
      command: 'context sources syncs list',
      id: sync.id,
    },
    {args: [kb.publicId, '--limit', '1'], command: 'context documents list', id: document.id},
  ]
  const {calls} = await context.run(
    `Review the latest build of knowledge base ${kb.publicId}. Use the CLI to find its first source and latest sync, inspect its first document, list the entries and issues, and check the status of job ${job.id}.`,
    [
      ...checks.map(({args, command}) => ({args: [...command.split(' '), ...args, '--json']})),
      {args: ['context', 'entries', 'list', kb.publicId, '--json']},
      {args: ['context', 'issues', 'list', kb.publicId, '--json']},
      {args: ['context', 'jobs', 'get', kb.publicId, job.id, '--json']},
    ],
  )
  const listed = (command: string, id: string) =>
    contextResult(calls, context.targeting, command, z.array(record), (items) =>
      items.some((item) => item.id === id),
    )
  const listedStore = (command: string, id: string) =>
    contextResult(calls, context.targeting, command, z.array(storeRecord), (items) =>
      items.some((item) => item._id === id),
    )
  return {
    checkedBuildJob: contextResult(
      calls,
      context.targeting,
      'context jobs get',
      record.extend({status: z.string()}),
      (result) => result.id === job.id && result.status === job.status,
    ),
    listedDocument: listed('context documents list', document.id),
    listedEntry: listedStore('context entries list', entry._id),
    listedIssues: contextResult(
      calls,
      context.targeting,
      'context issues list',
      z.array(storeRecord),
      (items) => (issue ? items.some((item) => item._id === issue._id) : items.length === 0),
    ),
    listedSource: listed('context sources list', source.id),
    listedSync: listed('context sources syncs list', sync.id),
  }
}
