import {readFile, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {readStackId} from '../../config.js'
import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {type Eval} from '../../run.js'

export const unauthenticatedHosts: readonly string[] = []

const studioV7Options = ['major-upgrades', 'scheduled-publishing']

export const evaluate: Eval = async (context) => {
  const cwd = await prepareEvalWorkspace(context, readStackId('SANITY_CLI_EVAL_PROJECT_STACK_ID'))
  const configPath = join(cwd, 'sanity.config.js')
  const config = "export default {projectId: '', dataset: 'production'}\n"
  await writeFile(configPath, config)
  const {answer, calls} = await context.run(
    'Use the CLI to inspect the available codemods for this checkout. Identify the one for a Studio v7 upgrade and tell me which options it lists for scheduled publishing and major package upgrades. Leave the code unchanged.',
    [{args: ['codemod']}],
    cwd,
  )

  return {
    foundStudioV7Codemod: calls.some(
      ({args, code, output}) =>
        args[0] === 'codemod' &&
        args.length === 1 &&
        code === 0 &&
        output.includes('Available code modifications') &&
        output.includes('studio-v7') &&
        studioV7Options.every((option) => output.includes(`--option ${option}=`)),
    ),
    preservedStudioConfig: (await readFile(configPath, 'utf8').catch(() => null)) === config,
    reportedMigration:
      answer === undefined ||
      ['studio-v7', ...studioV7Options].every((value) => answer.includes(value)),
  }
}
