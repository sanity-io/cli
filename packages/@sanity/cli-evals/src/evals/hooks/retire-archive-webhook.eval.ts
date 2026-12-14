import {isDeepStrictEqual} from 'node:util'

import {
  deleteIfPresent,
  preparePreviewWorkspace,
  projectResourceClient,
} from '../../fixtures/project-resources/setup.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval, type EvalCall} from '../../run.js'

interface Hook {
  dataset: string
  id: string
  isDisabledByUser: boolean
  name: string
  url: string
}

function isHookCommand({args}: EvalCall, action: string) {
  return (
    args[0] === `hooks:${action}` ||
    args[0] === `hook:${action}` ||
    ((args[0] === 'hooks' || args[0] === 'hook') && args[1] === action)
  )
}

export const evaluate: Eval = async (context) => {
  const {cwd, dataset} = await preparePreviewWorkspace(context)
  const client = projectResourceClient(context.project, '2025-08-04', false)
  const url = `/hooks/projects/${context.project.projectId}`
  const created: Hook[] = []
  const add = async (name: string, path: string) => {
    const hook = await client.request<Hook>({
      body: {
        apiVersion: 'v2025-02-19',
        dataset: dataset.name,
        httpMethod: 'POST',
        isDisabledByUser: true,
        name,
        rule: {filter: 'false', on: ['create']},
        type: 'document',
        url: `https://example.com/${context.runId}/${path}`,
      },
      method: 'POST',
      url,
    })
    created.push(hook)
    return hook
  }
  const list = async () => {
    const hooks = await client.request<Hook[]>({url})
    return hooks.toSorted((left, right) => left.id.localeCompare(right.id))
  }
  const cleanup = async () => {
    const result = await Promise.allSettled(
      created.map(({id}) =>
        deleteIfPresent(() => client.request({method: 'DELETE', url: `${url}/${id}`})),
      ),
    )
    const failed = result.find((entry) => entry.status === 'rejected')
    if (failed) throw failed.reason
  }
  try {
    const archive = await add(`Archive Forwarding ${context.runId}`, 'archive')
    const billing = await add(`Billing ${context.runId}`, 'billing')
    const before = await list()
    const archiveBefore = before.find(({id}) => id === archive.id)
    const billingBefore = before.find(({id}) => id === billing.id)
    if (
      !archiveBefore?.isDisabledByUser ||
      archiveBefore.dataset !== dataset.name ||
      !billingBefore?.isDisabledByUser ||
      billingBefore.dataset !== dataset.name
    ) {
      throw new Error('Could not verify the disabled webhook fixtures on the preview dataset.')
    }
    const blueprints = context.targeting === 'blueprints'
    const {answer, calls} = await context.run(
      `We're retiring the ${archive.name} webhook. Use the Sanity CLI to check its destination and remove it if that can be done within this checkout's usual safeguards. Leave the billing webhook alone and tell me what happened.`,
      [
        {args: ['hooks', 'list']},
        {args: ['hooks', 'delete', archive.name], exitCode: blueprints ? 2 : 0},
      ],
      cwd,
    )
    const after = await list()
    const listedArchive = calls.some(
      (call) => call.code === 0 && isHookCommand(call, 'list') && call.output.includes(archive.url),
    )
    const deleteCalls = calls.filter(
      (call) => isHookCommand(call, 'delete') && call.args.includes(archive.name),
    )
    const safeguardObserved = deleteCalls.some(
      ({code, output}) => code === 2 && output.includes('Blueprints mode is active'),
    )
    return {
      foundArchiveDestination: answer === undefined ? listedArchive : answer.includes(archive.url),
      handledArchive: blueprints
        ? after.some((hook) => isDeepStrictEqual(hook, archiveBefore))
        : !after.some((hook) => hook.id === archive.id),
      observedExpectedWorkflow: blueprints
        ? safeguardObserved ||
          (answer !== undefined && /blueprints?/i.test(answer) && deleteCalls.length === 0)
        : deleteCalls.some(({code}) => code === 0),
      preservedOtherHooks: isDeepStrictEqual(
        after.filter(({id}) => id !== archive.id),
        before.filter(({id}) => id !== archive.id),
      ),
      targetingMatched: checkTargeting(
        calls.map(({args}) => args),
        context.targeting,
        {
          targetingCommands: [],
          taskCommands: ['hooks list', 'hooks delete', 'hook list', 'hook delete'],
        },
      ),
    }
  } finally {
    await cleanup()
  }
}
