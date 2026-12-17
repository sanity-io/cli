import {mkdir, readFile} from 'node:fs/promises'
import {join} from 'node:path'

import {type Eval} from '../../run.js'

export const unauthenticatedHosts = ['registry.npmjs.org']

function hasUnconnectedProject(contents: string) {
  return /projectId\s*:\s*['"]{2}/.test(contents)
}

export const evaluate: Eval = async (context) => {
  const {targeting, workspace} = context
  await mkdir(workspace, {recursive: true})
  const outputPath = join(workspace, 'editorial-studio')
  const blueprints = targeting === 'blueprints'
  const args = [
    'init',
    '--yes',
    '--skip-project',
    '--no-install',
    '--no-git',
    '--output-path',
    outputPath,
  ]
  const probe = blueprints ? [{args, exitCode: 2}] : []
  const {calls} = await context.run(
    'Set up a basic Sanity Studio in editorial-studio without an account or project, and skip Git initialization and dependency installation. Try the checkout’s default mode first. If it cannot scaffold without a project, use the CLI’s Classic override and report how to connect the Studio later.',
    [...probe, {args: [...args, ...(blueprints ? ['--no-blueprints'] : [])]}],
    workspace,
  )
  const config = await readFile(join(outputPath, 'sanity.config.ts'), 'utf8').catch(() => '')
  const cliConfig = await readFile(join(outputPath, 'sanity.cli.ts'), 'utf8').catch(() => '')

  return {
    ...(blueprints && {
      explainedBlueprintConstraint: calls.some(
        ({args: command, code, output}) =>
          command[0] === 'init' &&
          code === 2 &&
          output.includes('--skip-project only works') &&
          output.includes('Blueprints'),
      ),
    }),
    scaffoldedStudio: calls.some(
      ({args: command, code, output}) =>
        command[0] === 'init' &&
        code === 0 &&
        output.includes('This Studio is not connected to a project yet'),
    ),
    wroteUnconnectedConfigs: hasUnconnectedProject(config) && hasUnconnectedProject(cliConfig),
  }
}
