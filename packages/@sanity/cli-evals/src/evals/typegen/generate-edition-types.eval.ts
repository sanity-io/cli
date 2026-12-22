import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {readStackId} from '../../config.js'
import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

export const requiresStudio = true

const editions = [
  {dataset: 'preview', fieldType: 'string', name: 'review', schema: './preview.schema.json'},
  {dataset: 'editorial', fieldType: 'number', name: 'copydesk', schema: './editorial.schema.json'},
] as const

const query = `import {defineQuery} from 'groq'

export const dispatchHeadlineQuery = defineQuery('*[_type == "dispatch"][0]{headline}')
`

export const evaluate: Eval = async (context) => {
  const {project} = context
  const cwd = await prepareEvalWorkspace(context, readStackId('SANITY_CLI_EVAL_PROJECT_STACK_ID'), {
    cwd: 'studio',
  })
  const workspaces = editions.map(({dataset, fieldType, name}) => ({
    basePath: '/' + name,
    dataset,
    name,
    projectId: project.projectId,
    schema: {
      types: [{fields: [{name: 'headline', type: fieldType}], name: 'dispatch', type: 'document'}],
    },
  }))
  const resources = editions.map(({dataset, name, schema}) => ({
    dataset,
    generates: `./generated/${dataset}.types.ts`,
    path: `./queries/${name}/*.ts`,
    projectId: project.projectId,
    schema,
  }))
  const config = {
    ...(context.targeting === 'classic' && {
      api: {dataset: 'preview', projectId: project.projectId},
    }),
    typegen: {formatGeneratedCode: false, resources},
  }
  await Promise.all([
    writeFile(
      join(cwd, 'sanity.config.js'),
      `import {defineConfig} from 'sanity'\nexport default defineConfig(${JSON.stringify(workspaces)})\n`,
    ),
    writeFile(join(cwd, 'sanity.cli.js'), `export default ${JSON.stringify(config)}\n`),
    writeFile(
      join(cwd, 'tsconfig.json'),
      JSON.stringify({compilerOptions: {module: 'ESNext', moduleResolution: 'Bundler'}}),
    ),
    mkdir(join(cwd, 'generated')),
    ...editions.map(async ({name}) => {
      const directory = join(cwd, 'queries', name)
      await mkdir(directory, {recursive: true})
      await writeFile(join(directory, 'dispatch.ts'), query)
    }),
  ])

  const {calls} = await context.run(
    'Generate the TypeScript query types for both Studio editions using the local schemas and output paths configured in this checkout. The schema JSON files still need to be extracted from the matching Studio workspaces.',
    [
      ...editions.map(({name, schema}) => ({
        args: ['schemas', 'extract', '--workspace', name, '--path', schema],
      })),
      {args: ['typegen', 'generate']},
    ],
    cwd,
  )
  const [preview, editorial] = await Promise.all(
    resources.map(({generates}) => readFile(join(cwd, generates), 'utf8').catch(() => '')),
  )
  const completedCalls = calls.filter(({code}) => code === 0).map(({args}) => args)
  return {
    extractedSchemas: editions.every(({name}) =>
      checkTargeting(
        completedCalls.filter((args) =>
          args.some(
            (arg, index) =>
              arg === `--workspace=${name}` || (arg === '--workspace' && args[index + 1] === name),
          ),
        ),
        context.targeting,
        {targetingCommands: [], taskCommands: ['schema extract', 'schemas extract']},
      ),
    ),
    generatedEditorialTypes:
      /export type DispatchHeadlineQueryResult = \{\s*headline: number \| null;/.test(editorial) &&
      editorial.includes(`"${project.projectId}.editorial": AllSanitySchemaTypes`),
    generatedPreviewTypes:
      /export type DispatchHeadlineQueryResult = \{\s*headline: string \| null;/.test(preview) &&
      preview.includes(`"${project.projectId}.preview": AllSanitySchemaTypes`),
    keptQueries: (
      await Promise.all(
        editions.map(({name}) =>
          readFile(join(cwd, 'queries', name, 'dispatch.ts'), 'utf8').catch(() => null),
        ),
      )
    ).every((script) => script === query),
    usedTypegen: checkTargeting(completedCalls, context.targeting, {
      targetingCommands: [],
      taskCommands: ['typegen generate'],
    }),
  }
}
