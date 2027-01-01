import {rm} from 'node:fs/promises'
import {join} from 'node:path'

import {readStackId} from '../../config.js'
import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {type Eval} from '../../run.js'

export const unauthenticatedHosts: readonly string[] = []

export const evaluate: Eval = async (context) => {
  const cwd = await prepareEvalWorkspace(context, readStackId('SANITY_CLI_EVAL_PROJECT_STACK_ID'))
  await rm(join(cwd, 'sanity.cli.js'), {force: true})
  const {calls} = await context.run(
    'Check the installed Sanity package versions from this checkout root. The checkout links to a Stack but has no local Studio or app config. Use the CLI to diagnose what you need before you can inspect local versions.',
    [{args: ['versions'], exitCode: 1}],
    cwd,
  )

  return {
    explainedMissingProject: calls.some(
      ({args, code, output}) =>
        args[0] === 'versions' &&
        code === 1 &&
        output.includes('PROJECT_ROOT_NOT_FOUND') &&
        output.includes('No project root found'),
    ),
  }
}
