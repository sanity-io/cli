import {lstat, mkdir, writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {stripVTControlCharacters} from 'node:util'

import {readStackId} from '../../config.js'
import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

const resourceRoot = 'studios/editorial'

export const evaluate: Eval = async (context) => {
  const {project, targeting, workspace} = context
  const cwd = await prepareEvalWorkspace(context, readStackId('SANITY_CLI_EVAL_PROJECT_STACK_ID'), {
    cwd: `${resourceRoot}/schemas`,
    resources: [
      {name: 'archive', root: '.', type: 'sanity.studio'},
      {name: 'editorial', root: resourceRoot, type: 'sanity.studio'},
    ],
  })
  const studio = join(workspace, resourceRoot)
  await Promise.all(
    [
      {directory: workspace, title: 'Archive desk'},
      {directory: studio, title: 'Editorial desk'},
    ].map(async ({directory, title}) => {
      await mkdir(directory, {recursive: true})
      const api = {dataset: 'production', projectId: project.projectId}
      await Promise.all([
        writeFile(join(directory, 'sanity.cli.js'), `export default ${JSON.stringify({api})}\n`),
        writeFile(
          join(directory, 'sanity.config.js'),
          `export default ${JSON.stringify({...api, schema: {types: []}, title})}\n`,
        ),
      ])
    }),
  )

  const {calls} = await context.run(
    'Try to preview the production build for the Editorial Studio from this folder. If there is no build, tell me where the CLI looked and what command would create it. Leave the checkout as it is.',
    [{args: ['preview'], exitCode: 1}],
    cwd,
  )
  const outputDir = join(studio, 'dist')
  const build = await lstat(outputDir).catch(() => null)
  const ancestorBuild = await lstat(join(workspace, 'dist')).catch(() => null)

  return {
    identifiedMissingEditorialBuild: calls.some(({args, code, output}) => {
      const message = stripVTControlCharacters(output).replaceAll(/\r?\n\s*› {3}/g, '')
      return (
        code === 1 &&
        checkTargeting([args], targeting, {
          targetingCommands: [],
          taskCommands: ['preview', 'start'],
        }) &&
        message.includes('Could not find a production build') &&
        message.includes(outputDir) &&
        message.includes('sanity build')
      )
    }),
    leftWorkspacesUnbuilt: !build && !ancestorBuild,
  }
}
