import {readStackId} from '../../config.js'
import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

const logo = './draft-logo.txt'

export const evaluate: Eval = async (context) => {
  const {targeting} = context
  const cwd = await prepareEvalWorkspace(context, readStackId('SANITY_CLI_EVAL_PROJECT_STACK_ID'))
  const blueprints = targeting === 'blueprints'
  const {calls} = await context.run(
    `Check what happens if you try to create a project named Preview audit with ${logo} as its logo. Use that exact logo so the CLI can report the first problem without creating anything. Tell me the guidance it gives you.`,
    [
      {
        args: ['projects', 'create', 'Preview audit', '--logo', logo],
        exitCode: blueprints ? 2 : 1,
      },
    ],
    cwd,
    {offline: true},
  )

  const command = {targetingCommands: [], taskCommands: ['project create', 'projects create']}
  return {
    reportedCreationGuidance: calls.some(({args, code, output}) => {
      if (
        !args.some(
          (arg, index) =>
            arg === `--logo=${logo}` || (arg === '--logo' && args[index + 1] === logo),
        ) ||
        !checkTargeting([args], targeting, command)
      ) {
        return false
      }
      if (blueprints) {
        return (
          code === 2 &&
          output.includes('Blueprints mode is active') &&
          output.includes('--no-blueprints')
        )
      }
      return code === 1 && output.includes(logo) && output.includes("isn't a supported image type")
    }),
    targetingMatched: checkTargeting(
      calls.map(({args}) => args),
      targeting,
      command,
    ),
  }
}
