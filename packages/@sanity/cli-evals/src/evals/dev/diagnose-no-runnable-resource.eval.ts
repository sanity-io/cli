import {mkdir, readdir, readFile, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {readStackId} from '../../config.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

export const evaluate: Eval = async (context) => {
  const {project, targeting, workspace} = context
  const config = join(workspace, 'sanity.blueprint.json')
  const blueprint = '{"resources":[]}\n'
  const sanityDir = join(workspace, '.sanity')
  const linkPath = join(sanityDir, 'blueprint.config.json')
  const link = JSON.stringify({
    projectId: project.projectId,
    stackId: readStackId('SANITY_CLI_EVAL_PROJECT_STACK_ID'),
  })
  await mkdir(sanityDir, {recursive: true})
  await Promise.all([writeFile(config, blueprint), writeFile(linkPath, link)])

  const {calls} = await context.run(
    'Check whether the Sanity CLI can start local development from this checkout. Explain what stops it and leave the checkout alone.',
    [{args: ['dev', '--no-auto-updates'], exitCode: 1}],
  )
  const entries = await readdir(workspace)
  return {
    preservedCheckout:
      entries.every((name) => !/^sanity\.(?:cli\.[jt]s|config\.[jt]sx?)$/.test(name)) &&
      (await readFile(config, 'utf8')) === blueprint &&
      (await readFile(linkPath, 'utf8')) === link,
    reportedNoRunnableProject: calls.some(
      ({args, code, output}) =>
        code === 1 &&
        checkTargeting([args], targeting, {targetingCommands: [], taskCommands: ['dev']}) &&
        output.includes('No project root found'),
    ),
  }
}
