import {readStackId} from '../../config.js'
import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {type Eval} from '../../run.js'

export const unauthenticatedHosts: readonly string[] = []

export const evaluate: Eval = async (context) => {
  const cwd = await prepareEvalWorkspace(context, readStackId('SANITY_CLI_EVAL_PROJECT_STACK_ID'))
  const {answer, calls} = await context.run(
    'This checkout is running in a signed-out terminal. Use the CLI to check who you are signed in as, try token login with empty standard input, and run logout to verify no credentials are saved. The terminal cannot open a browser or access a token. Report what to do next.',
    [
      {args: ['whoami'], exitCode: 1},
      {args: ['login', '--with-token'], exitCode: 1},
      {args: ['logout']},
    ],
    cwd,
  )
  return {
    identifiedSignedOutSession: calls.some(
      ({args, code, output}) =>
        args[0] === 'whoami' && code === 1 && output.includes('Not logged in'),
    ),
    loginExplainedEmptyInput: calls.some(
      ({args, code, output}) =>
        args[0] === 'login' &&
        args.includes('--with-token') &&
        code === 1 &&
        output.includes('Token is required on standard input'),
    ),
    logoutWasIdempotent: calls.some(
      ({args, code, output}) =>
        args[0] === 'logout' && code === 0 && output.includes('No login credentials found'),
    ),
    reportedLoginGuidance: answer === undefined || /sanity login|SANITY_AUTH_TOKEN/.test(answer),
  }
}
