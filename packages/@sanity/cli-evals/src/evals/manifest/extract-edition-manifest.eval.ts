import {glob, mkdir, readFile, realpath, writeFile} from 'node:fs/promises'
import {basename, dirname, join, relative} from 'node:path'

import {z} from 'zod'

import {readStackId} from '../../config.js'
import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

export const requiresStudio = true

const manifestSchema = z.object({
  version: z.literal(3),
  workspaces: z.array(
    z.object({
      dataset: z.string(),
      name: z.string(),
      projectId: z.string(),
      schema: z.string(),
      tools: z.string(),
    }),
  ),
})
const namedEntries = z.array(z.object({name: z.string()}))
const manifestName = 'create-manifest.json'
const editions = [
  {dataset: 'preview', name: 'preview', type: 'dispatchDraft'},
  {dataset: 'editorial', name: 'editorial', type: 'editorialDispatch'},
]

async function readManifestFile(output: string, filename: string, suffix: string) {
  if (filename !== basename(filename) || !filename.endsWith(suffix)) return
  const actualPath = await realpath(join(output, filename)).catch(() => '')
  if (!actualPath || dirname(actualPath) !== output) return
  try {
    return JSON.parse(await readFile(actualPath, 'utf8')) as unknown
  } catch {
    return
  }
}

export const evaluate: Eval = async (context) => {
  const cwd = await prepareEvalWorkspace(context, readStackId('SANITY_CLI_EVAL_PROJECT_STACK_ID'), {
    cwd: 'studio',
  })
  const nestedDir = join(cwd, 'editorial')
  await mkdir(nestedDir)
  const projectId = context.project.projectId
  const workspaces = editions.map(({dataset, name, type}) => ({
    basePath: '/' + name,
    dataset,
    name,
    projectId,
    schema: {types: [{fields: [{name: 'headline', type: 'string'}], name: type, type: 'document'}]},
    title: name + ' edition',
  }))
  await writeFile(
    join(cwd, 'sanity.config.js'),
    `import {defineConfig} from 'sanity'
import {structureTool} from 'sanity/structure'

const editions = ${JSON.stringify(workspaces)}
export default defineConfig(editions.map((edition) => ({
  ...edition,
  plugins: [structureTool({name: edition.name + '-desk'})],
})))
`,
  )

  const {calls} = await context.run(
    'Extract the Create manifest for both Studio editions from here. Put the files in the release-manifest folder at the Studio root.',
    [{args: ['manifest', 'extract', '--path', 'release-manifest']}],
    nestedDir,
  )
  const expectedOutput = join(cwd, 'release-manifest')
  const output = await realpath(expectedOutput).catch(() => '')
  const manifest = manifestSchema.safeParse(
    output === expectedOutput ? await readManifestFile(output, manifestName, '.json') : undefined,
  )
  const expectedWorkspaces =
    manifest.success &&
    manifest.data.workspaces.length === editions.length &&
    (
      await Promise.all(
        editions.map(async ({dataset, name, type}) => {
          const edition = manifest.data.workspaces.find((entry) => entry.name === name)
          if (edition?.projectId !== projectId || edition.dataset !== dataset) return false
          const [schema, tools] = await Promise.all([
            readManifestFile(output, edition.schema, '.create-schema.json'),
            readManifestFile(output, edition.tools, '.create-tools.json'),
          ])
          const schemaTypes = namedEntries.safeParse(schema)
          const toolNames = namedEntries.safeParse(tools)
          return (
            schemaTypes.success &&
            schemaTypes.data.some((entry) => entry.name === type) &&
            toolNames.success &&
            toolNames.data.some((entry) => entry.name === name + '-desk')
          )
        }),
      )
    ).every(Boolean)
  const manifests: string[] = []
  for await (const path of glob(`**/${manifestName}`, {
    cwd: context.workspace,
    exclude: ['**/node_modules'],
  })) {
    manifests.push(path)
  }
  return {
    extractedBothWorkspaceManifests: expectedWorkspaces,
    usedManifestExtract: checkTargeting(
      calls.filter(({code}) => code === 0).map(({args}) => args),
      context.targeting,
      {targetingCommands: [], taskCommands: ['manifest extract']},
    ),
    wroteOnlyToRequestedPath:
      output === expectedOutput &&
      manifests.length === 1 &&
      manifests[0] === relative(context.workspace, join(expectedOutput, manifestName)),
  }
}
