import {writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

export const evaluate: Eval = async (context) => {
  const {project, targeting} = context
  const stackId = 'ST-manage-organization-eval'
  const cwd = await prepareEvalWorkspace(context, stackId)
  const organizationId = 'eval-dashboard-organization'
  await writeFile(
    join(cwd, '.sanity/blueprint.config.json'),
    JSON.stringify({organizationId, stackId}),
  )

  const domain = project.sanityEnv === 'staging' ? 'www.sanity.work' : 'www.sanity.io'
  const path =
    targeting === 'blueprints'
      ? `/organizations/${organizationId}`
      : `/manage/project/${project.projectId}`
  const url = `https://${domain}${path}`
  const {answer, calls} = await context.run(
    'Get the Dashboard URL for this checkout so I can paste it into a handoff. Print the URL without opening it.',
    [{args: ['manage', '--print-url']}],
    cwd,
  )

  return {
    printedDashboardUrl: calls.some(
      ({args, code, output}) =>
        code === 0 &&
        args.includes('--print-url') &&
        checkTargeting([args], targeting, {targetingCommands: [], taskCommands: ['manage']}) &&
        output.split('\n').includes(url),
    ),
    reportedDashboardUrl: answer === undefined || answer.includes(url),
  }
}
