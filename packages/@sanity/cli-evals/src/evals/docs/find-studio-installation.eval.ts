import {readStackId} from '../../config.js'
import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {type Eval} from '../../run.js'

export const unauthenticatedHosts = ['www.sanity.io', 'www.sanity.work']

export const evaluate: Eval = async (context) => {
  const cwd = await prepareEvalWorkspace(context, readStackId('SANITY_CLI_EVAL_PROJECT_STACK_ID'))
  const page = '/docs/studio/installation'
  const {answer, calls} = await context.run(
    'Use the CLI to find the Studio installation guide in the public Sanity docs and read its contents in the terminal. Tell me what command the guide uses to create a new Studio.',
    [
      {args: ['docs', 'search', 'install Sanity Studio', '--limit', '5']},
      {args: ['docs', 'read', page]},
    ],
    cwd,
  )

  return {
    foundInstallationGuide: calls.some(
      ({args, code, output}) =>
        args[0] === 'docs' && args[1] === 'search' && code === 0 && output.includes(page),
    ),
    readInstallationGuide: calls.some(
      ({args, code, output}) =>
        args[0] === 'docs' &&
        args[1] === 'read' &&
        code === 0 &&
        output.includes('# Installation') &&
        output.includes('npm create sanity'),
    ),
    reportedInstallCommand: answer === undefined || /\bnpm (?:create|init) sanity\b/.test(answer),
  }
}
