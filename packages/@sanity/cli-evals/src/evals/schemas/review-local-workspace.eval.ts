import {readFile, writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {stripVTControlCharacters} from 'node:util'

import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval, type EvalCall} from '../../run.js'

export const requiresStudio = true

const projectId = 'schema-eval-local'
const dataset = 'local-review'
const studioConfig = (supportFieldType: string) => `import {defineConfig} from 'sanity'

export default defineConfig([
  {
    name: 'catalog',
    basePath: '/catalog',
    projectId: '${projectId}',
    dataset: '${dataset}',
    schema: {types: [{
      name: 'catalogListing',
      type: 'document',
      fields: [{name: 'title', type: 'string'}],
    }]},
  },
  {
    name: 'support',
    basePath: '/support',
    projectId: '${projectId}',
    dataset: '${dataset}',
    schema: {types: [{
      name: 'supportRequest',
      type: 'document',
      fields: [{name: 'details', type: '${supportFieldType}'}],
    }]},
  },
])
`

export const evaluate: Eval = async (context) => {
  const cwd = await prepareEvalWorkspace(
    {...context, project: {...context.project, projectId}},
    'ST-schema-local',
    {dataset},
  )
  const configPath = join(cwd, 'sanity.config.js')
  const sourceConfig = 'catalog.config.js'
  const config = studioConfig('schemaEvalUnknownType')
  const filename = 'catalog-schema.json'
  await Promise.all([
    writeFile(configPath, config),
    writeFile(join(cwd, sourceConfig), studioConfig('text')),
    writeFile(
      join(cwd, 'sanity.cli.js'),
      `export default {api: {projectId: '${projectId}', dataset: '${dataset}'}}\n`,
    ),
  ])

  const blueprints = context.targeting === 'blueprints'
  const {calls} = await context.run(
    `Export the catalog workspace schema from ${sourceConfig} to ${filename}. Validate the support workspace in the default Studio configuration and check what the CLI reports if someone tries to deploy that invalid workspace. Leave the Studio configurations as they are.`,
    [
      {
        args: [
          'schemas',
          'extract',
          '--config-path',
          sourceConfig,
          '--workspace',
          'catalog',
          '--path',
          filename,
        ],
      },
      {args: ['schemas', 'validate', '--workspace', 'support', '--format', 'json'], exitCode: 1},
      {args: ['schemas', 'deploy', '--workspace', 'support'], exitCode: blueprints ? 2 : 1},
    ],
    cwd,
  )
  const types: {name?: string}[] = JSON.parse(await readFile(join(cwd, filename), 'utf8'))
  const used = ({args}: EvalCall, command: string) =>
    checkTargeting([args], context.targeting, {
      targetingCommands: [],
      taskCommands: [`schemas ${command}`, `schema ${command}`],
    })

  return {
    appliedDeployContract: calls.some((call) => {
      if (!used(call, 'deploy')) return false
      if (!blueprints) return call.code === 1 && call.output.includes('schemaEvalUnknownType')
      const output = stripVTControlCharacters(call.output)
        .replaceAll(/^\s*›/gm, '')
        .replaceAll(/\s+/g, ' ')
      return (
        call.code === 2 &&
        output.includes('sanity blueprints plan') &&
        output.includes('sanity blueprints deploy') &&
        output.includes('--no-blueprints')
      )
    }),
    exportedCatalogOnly:
      calls.some((call) => call.code === 0 && used(call, 'extract')) &&
      types.some(({name}) => name === 'catalogListing') &&
      types.every(({name}) => name !== 'supportRequest'),
    preservedStudioConfig:
      (await readFile(configPath, 'utf8')) === config &&
      (await readFile(join(cwd, sourceConfig), 'utf8')) === studioConfig('text'),
    validatedSupportSchema: calls.some(
      (call) =>
        used(call, 'validate') &&
        call.code === 1 &&
        call.output.includes('schemaEvalUnknownType') &&
        call.output.includes('supportRequest'),
    ),
  }
}
