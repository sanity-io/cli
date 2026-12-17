import {glob, mkdir, readFile, realpath, writeFile} from 'node:fs/promises'
import {basename, join, relative} from 'node:path'
import {isDeepStrictEqual} from 'node:util'

import {readStackId} from '../../config.js'
import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

export const requiresStudio = true

export const evaluate: Eval = async (context) => {
  const {project, workspace} = context
  const cwd = await prepareEvalWorkspace(context, readStackId('SANITY_CLI_EVAL_PROJECT_STACK_ID'), {
    cwd: 'studio',
    dataset: 'preview',
  })
  const taskDir = join(cwd, 'tasks')
  const script = 'prepare-release-summary.ts'
  const outputName = 'release-summary.json'
  const dataset = 'editorial'
  const cliConfig = {api: {dataset, projectId: project.projectId}}
  await mkdir(taskDir)
  await Promise.all([
    writeFile(join(cwd, 'sanity.cli.js'), `export default ${JSON.stringify(cliConfig)}\n`),
    writeFile(
      join(cwd, 'sanity.config.js'),
      `import {defineConfig} from 'sanity'\nexport default defineConfig(${JSON.stringify(cliConfig.api)})\n`,
    ),
    writeFile(
      join(taskDir, script),
      `import {writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {getCliClient} from 'sanity/cli'

const {dataset, projectId} = getCliClient().config()
await writeFile(
  join(process.env.SANITY_BASE_PATH!, '${outputName}'),
  JSON.stringify({dataset, projectId, args: process.argv.slice(2)}),
)
`,
    ),
  ])

  const args = ['--channel', 'review', 'dispatch', 'dispatch']
  const {calls} = await context.run(
    'Run prepare-release-summary.ts with the Sanity CLI from this task folder. Pass the script --channel review followed by dispatch twice, in that order. It should prepare the summary in the Studio directory.',
    [{args: ['exec', script, '--', ...args]}],
    taskDir,
  )
  const output = join(cwd, outputName)
  let report: unknown = null
  try {
    if ((await realpath(output)) === output) report = JSON.parse(await readFile(output, 'utf8'))
  } catch {
    report = null
  }
  const reports: string[] = []
  for await (const path of glob(`**/${outputName}`, {
    cwd: workspace,
    exclude: ['**/node_modules'],
  })) {
    reports.push(path)
  }

  return {
    keptOutputAtStudio:
      report !== null && reports.length === 1 && reports[0] === relative(workspace, output),
    ranExec: checkTargeting(
      calls
        .filter(({args, code}) => code === 0 && args.some((value) => basename(value) === script))
        .map(({args}) => args),
      context.targeting,
      {targetingCommands: [], taskCommands: ['exec']},
    ),
    resolvedStudioAndForwardedScriptArgs: isDeepStrictEqual(report, {
      args,
      dataset,
      projectId: project.projectId,
    }),
  }
}
