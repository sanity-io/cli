import {readFile, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {readStackId} from '../../config.js'
import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {type Eval} from '../../run.js'

export const evaluate: Eval = async (context) => {
  const title = 'Rights holder'
  const name = 'rightsHolder'
  const cwd = await prepareEvalWorkspace(context, readStackId('SANITY_CLI_EVAL_PROJECT_STACK_ID'))
  const config = join(cwd, 'sanity.cli.js')
  const configSource = 'export default {mediaLibrary: {aspectsPath: "./media-aspects"}}\n'
  await writeFile(config, configSource)

  const {calls} = await context.run(
    `Create a local Media Library aspect called "${title}" in the configured aspects directory. Leave it local for review.`,
    [{args: ['media', 'create-aspect', '--title', title]}],
    cwd,
  )
  const file = await readFile(join(cwd, 'media-aspects', `${name}.ts`), 'utf8').catch((error) => {
    if (error.code === 'ENOENT') return ''
    throw error
  })
  return {
    createdLocalAspect:
      calls.some(
        ({args, code}) =>
          code === 0 &&
          (args[0] === 'media:create-aspect' ||
            (args[0] === 'media' && args[1] === 'create-aspect')),
      ) &&
      file.includes('defineAssetAspect') &&
      file.includes(`name: '${name}'`) &&
      file.includes(`title: '${title}'`),
    preservedConfig: (await readFile(config, 'utf8')) === configSource,
  }
}
