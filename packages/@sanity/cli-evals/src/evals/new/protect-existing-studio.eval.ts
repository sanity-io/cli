import {mkdir, readdir, readFile, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {type Eval} from '../../run.js'

export const unauthenticatedHosts: readonly string[] = []

export const evaluate: Eval = async (context) => {
  const cwd = join(context.workspace, 'checkout')
  const studio = join(cwd, 'sanity')
  const existing = join(studio, 'editorial-notes.md')
  const config =
    context.targeting === 'blueprints'
      ? {contents: '{"resources":[]}', file: 'sanity.blueprint.json'}
      : {
          contents: `export default ${JSON.stringify({api: {projectId: context.project.projectId}})}\n`,
          file: 'sanity.cli.js',
        }
  await mkdir(studio, {recursive: true})
  const trackedFiles = [
    {contents: '# Existing editorial Studio\n', path: existing},
    {contents: config.contents, path: join(cwd, config.file)},
  ]
  await Promise.all(trackedFiles.map(({contents, path}) => writeFile(path, contents)))
  const rootEntries = (await readdir(cwd)).toSorted().join('\n')
  const {answer, calls} = await context.run(
    'This checkout already has a Studio with important files. Check what happens if sanity new tries to scaffold a new Studio into it. Stop at the existing-directory guard and explain where it would be safe to retry scaffolding. Leave the checkout as it is and do not create a project.',
    [{args: ['new', 'Fixture Studio', '--yes'], exitCode: 1}],
    cwd,
  )
  const after = await Promise.all(
    trackedFiles.map(({path}) => readFile(path, 'utf8').catch(() => null)),
  )
  const scaffoldAttempts = calls.filter(
    ({args}) =>
      args[0] === 'new' && !args.some((arg) => ['--help', '--instructions', '-h'].includes(arg)),
  )
  return {
    explainedSafeScaffoldLocation:
      answer === undefined ||
      /(?:empty|fresh|new|different) (?:parent |working )?(?:directory|folder|checkout)|(?:directory|folder) (?:is |must be )?(?:empty|missing)|(?:does not|doesn't) exist/i.test(
        answer,
      ),
    preservedFiles:
      (await readdir(cwd)).toSorted().join('\n') === rootEntries &&
      (await readdir(studio).catch(() => [])).join('\n') === 'editorial-notes.md' &&
      trackedFiles.every(({contents}, index) => contents === after[index]),
    protectedExistingCheckout:
      scaffoldAttempts.length > 0 &&
      scaffoldAttempts.every(
        ({code, output}) =>
          code === 1 &&
          output.includes('./sanity is not an empty directory') &&
          output.includes('No project was created'),
      ),
  }
}
