import {z} from 'zod'

import {readStackId} from '../../config.js'
import {projectResourceClient} from '../../fixtures/project-resources/setup.js'
import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

const endpoints = z.array(z.object({dataset: z.string(), tag: z.string()}))

export const evaluate: Eval = async (context) => {
  const client = projectResourceClient(context.project, '2025-09-19')
  const deployed = endpoints.parse(await client.request({url: '/apis/graphql'}))
  const cwd = await prepareEvalWorkspace(context, readStackId('SANITY_CLI_EVAL_PROJECT_STACK_ID'))
  const {calls} = await context.run(
    'Check which GraphQL APIs are deployed for this checkout. List their datasets and tags, or tell me if the project has no endpoints.',
    [{args: ['graphql', 'list']}],
    cwd,
  )

  return {
    listedProjectApis: calls.some(
      ({args, code, output}) =>
        code === 0 &&
        checkTargeting([args], context.targeting, {
          targetingCommands: [],
          taskCommands: ['graphql list'],
        }) &&
        (deployed.length === 0
          ? output.includes("This project doesn't have any GraphQL endpoints deployed.")
          : deployed.every(({dataset, tag}) => output.includes(`/graphql/${dataset}/${tag}`))),
    ),
  }
}
