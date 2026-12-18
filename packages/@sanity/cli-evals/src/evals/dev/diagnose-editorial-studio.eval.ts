import {lstat, readFile, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {readStackId} from '../../config.js'
import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

export const evaluate: Eval = async (context) => {
  const {project, targeting} = context
  const cwd = await prepareEvalWorkspace(context, readStackId('SANITY_CLI_EVAL_PROJECT_STACK_ID'), {
    cwd: 'studios/editorial',
    resources: [{name: 'editorial', root: 'studios/editorial', type: 'sanity.studio'}],
  })
  const config = join(cwd, 'sanity.config.js')
  const source = `export default {
  title: 'Editorial desk',
  projectId: ${JSON.stringify(project.projectId)},
  dataset: 'production',
  schema: {types: []},
}
`
  await writeFile(config, source)

  const {calls} = await context.run(
    'Try to start the Editorial Studio from this folder with the Sanity CLI. Tell me what configuration is missing if it cannot start. Leave the checkout as it is.',
    [{args: ['dev', '--no-auto-updates'], exitCode: 1}],
    cwd,
  )
  const createdConfig = await lstat(join(cwd, 'sanity.cli.js')).catch(() => null)
  const createdTypedConfig = await lstat(join(cwd, 'sanity.cli.ts')).catch(() => null)

  return {
    identifiedMissingCliConfig: calls.some(
      ({args, code, output}) =>
        code === 1 &&
        checkTargeting([args], targeting, {targetingCommands: [], taskCommands: ['dev']}) &&
        output.includes('No CLI config found') &&
        output.includes('studios/editorial/sanity.cli.(ts|js)'),
    ),
    preservedStudio:
      (await readFile(config, 'utf8')) === source && !createdConfig && !createdTypedConfig,
  }
}
