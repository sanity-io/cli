import {readStackId} from '../../config.js'
import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

const actions = [
  {action: 'create', args: ['', '--yes'], requiredInput: 'Token label cannot be empty'},
  {action: 'delete', args: ['--yes'], requiredInput: 'Token ID is required'},
  {action: 'rotate', args: [], requiredInput: 'Token is required'},
]

export const evaluate: Eval = async (context) => {
  const {targeting} = context
  const cwd = await prepareEvalWorkspace(context, readStackId('SANITY_CLI_EVAL_PROJECT_STACK_ID'))
  const {calls} = await context.run(
    'Use the Sanity CLI to check the guidance for creating an API token with an empty label, deleting one with no ID, and rotating one without a secret. Use unattended mode for create and delete, and keep all existing access as it is.',
    actions.map(({action, args}) => ({args: ['tokens', action, ...args], exitCode: 2})),
    cwd,
  )

  return {
    foundTokenWriteGuidance: actions.every(({action, requiredInput}) =>
      calls.some(({args, code, output}) => {
        if (
          code !== 2 ||
          !checkTargeting([args], targeting, {
            targetingCommands: [],
            taskCommands: [`tokens ${action}`, `token ${action}`],
          })
        )
          return false

        return targeting === 'blueprints'
          ? output.includes('Blueprints mode is active') && output.includes('--no-blueprints')
          : output.includes(requiredInput)
      }),
    ),
  }
}
