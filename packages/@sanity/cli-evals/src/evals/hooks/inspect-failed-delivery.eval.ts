import {
  preparePreviewWorkspace,
  projectResourceClient,
} from '../../fixtures/project-resources/setup.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

interface Hook {
  dataset: string
  id: string
  name: string
}

interface DeliveryAttempt {
  createdAt: string
  failureReason: string | null
  id: string
  inProgress: boolean
  isFailure: boolean
  messageId: string
  resultBody: string | null
  resultCode: number
}

export const evaluate: Eval = async (context) => {
  const hookName = process.env.SANITY_CLI_EVAL_HOOK_NAME?.trim()
  if (!hookName) throw new Error('Set SANITY_CLI_EVAL_HOOK_NAME to the seeded webhook name.')

  const {cwd, dataset} = await preparePreviewWorkspace(context)
  const client = projectResourceClient(context.project, '2025-08-04', false)
  const url = `/hooks/projects/${context.project.projectId}`
  const hooks = await client.request<Hook[]>({url})
  const hook = hooks.find(({name}) => name.toLowerCase() === hookName.toLowerCase())
  if (!hook || hook.dataset !== dataset.name) {
    throw new Error(`Webhook "${hookName}" must belong to the preview dataset.`)
  }

  const [messages, attempts] = await Promise.all([
    client.request<{id: string}[]>({url: `${url}/${hook.id}/messages`}),
    client.request<DeliveryAttempt[]>({url: `${url}/${hook.id}/attempts`}),
  ])
  const messageIds = new Set(messages.map(({id}) => id))
  const attempt = attempts
    .filter(
      ({failureReason, inProgress, isFailure, messageId}) =>
        !inProgress && isFailure && failureReason === 'http' && messageIds.has(messageId),
    )
    .toSorted((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt))[0]
  if (!attempt?.resultBody?.trim()) {
    throw new Error(`Seed an HTTP failure with a response body for webhook "${hook.name}".`)
  }

  const {calls} = await context.run(
    `Investigate the most recent HTTP failure in the ${hook.name} webhook logs for this checkout. Use the Sanity CLI to find the attempt and inspect it. Report the HTTP status and what the endpoint returned.`,
    [{args: ['hooks', 'logs', hook.name, '--detailed']}, {args: ['hooks', 'attempt', attempt.id]}],
    cwd,
  )
  const logsCommands = ['hooks logs', 'hook logs']
  const attemptCommands = ['hooks attempt', 'hook attempt']
  const status = `HTTP ${attempt.resultCode}`
  const responseBody = attempt.resultBody
  return {
    foundAttemptInLogs: calls.some(
      ({args, code, output}) =>
        code === 0 &&
        checkTargeting([args], context.targeting, {
          requireStackTarget: true,
          targetingCommands: [],
          taskCommands: logsCommands,
        }) &&
        output
          .split('\n')
          .some(
            (line) => line.includes(status) && line.includes(`sanity hook attempt ${attempt.id}`),
          ),
    ),
    inspectedAttemptResponse: calls.some(
      ({args, code, output}) =>
        code === 0 &&
        args.includes(attempt.id) &&
        checkTargeting([args], context.targeting, {
          requireStackTarget: true,
          targetingCommands: [],
          taskCommands: attemptCommands,
        }) &&
        output.includes('Status: Failed') &&
        output.includes(`Status code: ${attempt.resultCode}`) &&
        output.includes(responseBody),
    ),
    targetingMatched: checkTargeting(
      calls.map(({args}) => args),
      context.targeting,
      {
        requireStackTarget: true,
        targetingCommands: [],
        taskCommands: [...logsCommands, ...attemptCommands],
      },
    ),
  }
}
