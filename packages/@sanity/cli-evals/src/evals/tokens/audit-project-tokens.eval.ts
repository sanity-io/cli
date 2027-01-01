import {stripVTControlCharacters} from 'node:util'

import {z} from 'zod'

import {readStackId} from '../../config.js'
import {projectResourceClient} from '../../fixtures/project-resources/setup.js'
import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

const tokensPage = z.object({
  data: z.array(
    z.object({id: z.string(), managedBy: z.object({resourceType: z.string()}).nullish()}),
  ),
  nextCursor: z.string().nullable(),
})

export const evaluate: Eval = async (context) => {
  const {project, targeting} = context
  const client = projectResourceClient(project, '2025-07-11', false)
  let firstTokenId: string | undefined
  let nextCursor: string | null = null
  do {
    const page = tokensPage.parse(
      await client.request({
        query: nextCursor === null ? {} : {nextCursor},
        url: `/access/project/${project.projectId}/robots`,
      }),
    )
    firstTokenId = page.data.find(({managedBy}) => managedBy?.resourceType !== 'organization')?.id
    nextCursor = page.nextCursor
  } while (!firstTokenId && nextCursor !== null)

  const cwd = await prepareEvalWorkspace(context, readStackId('SANITY_CLI_EVAL_PROJECT_STACK_ID'))
  const {calls} = await context.run(
    'Use the Sanity CLI to check which API tokens are managed directly by the project for this checkout. Show the token IDs or tell me if there are none. Leave access as it is.',
    [{args: ['tokens', 'list', '--json']}],
    cwd,
  )

  return {
    listedProjectTokens: calls.some(({args, code, output}) => {
      if (
        code !== 0 ||
        !checkTargeting([args], targeting, {
          requireStackTarget: true,
          targetingCommands: [],
          taskCommands: ['tokens list', 'token list'],
        })
      )
        return false

      const visible = stripVTControlCharacters(output)
      if (!firstTokenId) {
        return (
          visible.includes('No API tokens found for this project.') || /^\s*\[\]\s*$/m.test(visible)
        )
      }
      return (
        visible.includes(JSON.stringify(firstTokenId)) ||
        visible.split('\n').some((line) => line.split('│')[2]?.trim() === firstTokenId)
      )
    }),
  }
}
