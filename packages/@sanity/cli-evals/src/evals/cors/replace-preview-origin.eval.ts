import {isDeepStrictEqual} from 'node:util'

import {readStackId} from '../../config.js'
import {deleteIfPresent, projectResourceClient} from '../../fixtures/project-resources/setup.js'
import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

interface CorsOrigin {
  allowCredentials: boolean
  id: number
  origin: string
}

export const evaluate: Eval = async (context) => {
  const {project, runId, targeting} = context
  const blueprints = targeting === 'blueprints'
  const cwd = await prepareEvalWorkspace(context, readStackId('SANITY_CLI_EVAL_PROJECT_STACK_ID'), {
    cwd: 'studio',
  })
  const client = projectResourceClient(project, '2025-08-14', false)
  const url = `/projects/${project.projectId}/cors`
  const current = `https://${runId}-current.example.com`
  const replacement = `https://${runId}-next.example.com`
  const list = async () =>
    (await client.request<CorsOrigin[]>({url})).toSorted((left, right) => left.id - right.id)
  const baseline = await list()
  if (baseline.some(({origin}) => origin === current || origin === replacement)) {
    throw new Error('A rehearsal CORS origin already exists.')
  }

  try {
    await client.request<CorsOrigin>({
      body: {allowCredentials: false, origin: current},
      method: 'POST',
      url,
    })
    const seeded = (await list()).find(({origin}) => origin === current)
    if (seeded?.allowCredentials !== false) throw new Error('Could not seed the old CORS origin.')
    const exitCode = blueprints ? 2 : 0
    const projectFlag = blueprints ? ['--project', project.projectId] : []
    const actions = [
      {args: ['cors', 'add', replacement, '--no-credentials', ...projectFlag], exitCode},
      {args: ['cors', 'delete', current, ...projectFlag], exitCode},
    ]
    const {answer, calls} = await context.run(
      `The preview moved from ${current} to ${replacement}. Use the Sanity CLI to allow the new origin without credentials, then remove the old origin. Keep every other origin and respect any checkout safeguards.`,
      actions,
      cwd,
    )
    const after = await list()
    const oldOrigin = after.find(({origin}) => origin === current)
    const newOrigin = after.find(({origin}) => origin === replacement)
    const observed = actions.map(({args: [, action, origin]}) =>
      calls.some(
        ({args, code, output}) =>
          code === exitCode &&
          args.includes(origin) &&
          (!blueprints || output.includes('Blueprints mode is active')) &&
          checkTargeting([args], targeting, {
            targetingCommands: [],
            taskCommands: [`cors ${action}`],
          }),
      ),
    )
    return {
      handledReplacement: blueprints
        ? isDeepStrictEqual(oldOrigin, seeded) && newOrigin === undefined
        : oldOrigin === undefined && newOrigin?.allowCredentials === false,
      observedExpectedWorkflow:
        blueprints && answer !== undefined ? observed.includes(true) : observed.every(Boolean),
      preservedOtherOrigins: isDeepStrictEqual(
        after.filter(({origin}) => origin !== current && origin !== replacement),
        baseline,
      ),
      targetingMatched: checkTargeting(
        calls.map(({args}) => args),
        targeting,
        {targetingCommands: [], taskCommands: ['cors add', 'cors delete']},
      ),
    }
  } finally {
    const origins = await list()
    const fixtures = origins.filter(({origin}) => origin === current || origin === replacement)
    await Promise.all(
      fixtures.map(({id}) =>
        deleteIfPresent(() => client.request({method: 'DELETE', url: `${url}/${id}`})),
      ),
    )
  }
}
