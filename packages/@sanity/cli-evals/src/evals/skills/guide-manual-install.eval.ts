import {readStackId} from '../../config.js'
import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {type Eval} from '../../run.js'

export const unauthenticatedHosts: readonly string[] = []

export const evaluate: Eval = async (context) => {
  const cwd = await prepareEvalWorkspace(context, readStackId('SANITY_CLI_EVAL_PROJECT_STACK_ID'))
  const {answer, calls} = await context.run(
    'This shell has no supported editor installed. Try to install Sanity agent skills with the CLI and tell me where to find the manual setup steps.',
    [{args: ['skills', 'install']}],
    cwd,
  )

  return {
    explainedManualSetup: calls.some(
      ({args, code, output}) =>
        args[0] === 'skills' &&
        args[1] === 'install' &&
        code === 0 &&
        output.includes('No supported editors detected') &&
        output.includes('https://www.sanity.io/docs/ai/skills'),
    ),
    reportedSetupGuide:
      answer === undefined || answer.includes('https://www.sanity.io/docs/ai/skills'),
  }
}
