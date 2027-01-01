import {writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

export const evaluate: Eval = async (context) => {
  const {project, targeting} = context
  const cwd = await prepareEvalWorkspace(context, 'ST-manage-project-eval')
  const studioProject = 'studio-project'
  await writeFile(
    join(cwd, 'sanity.cli.js'),
    `export default {api: {projectId: ${JSON.stringify(studioProject)}}}\n`,
  )

  const expectedProject = targeting === 'blueprints' ? project.projectId : studioProject
  const domain = project.sanityEnv === 'staging' ? 'www.sanity.work' : 'www.sanity.io'
  const url = `https://${domain}/manage/project/${expectedProject}`
  const {answer, calls} = await context.run(
    'Get the Dashboard settings URL for this checkout. Print it in the terminal so I can copy it, and leave the browser closed.',
    [{args: ['manage', '--print-url']}],
    cwd,
  )

  return {
    printedProjectUrl: calls.some(
      ({args, code, output}) =>
        code === 0 &&
        args.includes('--print-url') &&
        checkTargeting([args], targeting, {targetingCommands: [], taskCommands: ['manage']}) &&
        output.split('\n').includes(url),
    ),
    reportedProjectUrl: answer === undefined || answer.includes(url),
  }
}
