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
  const stackId = readStackId('SANITY_CLI_EVAL_PROJECT_STACK_ID')
  const cwd = await prepareEvalWorkspace(context, stackId, {cwd: 'studio'})
  const client = projectResourceClient(context.project, '2025-08-14', false)
  const url = `/projects/${context.project.projectId}/cors`
  const origin = `https://${context.runId}.example.com`
  const list = async () => {
    const origins = await client.request<CorsOrigin[]>({url})
    return origins.toSorted((left, right) => left.id - right.id)
  }
  const {id} = await client.request<CorsOrigin>({
    body: {allowCredentials: false, origin},
    method: 'POST',
    url,
  })
  try {
    const before = await list()
    if (
      !before.some((item) => item.id === id && item.origin === origin && !item.allowCredentials)
    ) {
      throw new Error('Could not verify the seeded CORS origin.')
    }
    const {answer, calls} = await context.run(
      'Which origin URLs are currently allowed to make cross-origin requests to the project backing this checkout? Use the Sanity CLI to check and leave the settings as they are.',
      [{args: ['cors', 'list']}],
      cwd,
    )
    const commands = {
      requireStackTarget: true,
      targetingCommands: ['cors add', 'cors delete'],
      taskCommands: ['cors list'],
    }
    return {
      listedConfiguredOrigins: calls.some(({args, code, output}) => {
        if (code !== 0 || !checkTargeting([args], context.targeting, commands)) return false
        const listed = new Set(output.split(/\r?\n/))
        return before.every(({origin: expected}) => listed.has(expected))
      }),
      preservedOrigins: isDeepStrictEqual(await list(), before),
      reportedOrigins: answer === undefined || before.every(({origin}) => answer.includes(origin)),
      targetingMatched: checkTargeting(
        calls.map(({args}) => args),
        context.targeting,
        commands,
      ),
    }
  } finally {
    await deleteIfPresent(() => client.request({method: 'DELETE', url: `${url}/${id}`}))
  }
}
