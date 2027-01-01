import {lstat, mkdir, readdir, readFile, realpath, writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {isDeepStrictEqual} from 'node:util'

import {readStackId} from '../../config.js'
import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

export const requiresStudio = true

const editorialRoot = 'studios/editorial'
const archiveRoot = 'studios/archive'
const dataset = 'production'
const editorialTitle = 'Editorial desk'
const targetingOptions = {targetingCommands: [], taskCommands: ['build']}

async function readArtifact(path: string) {
  const metadata = await lstat(path).catch(() => null)
  if (!metadata?.isFile() || (await realpath(path)) !== path) return ''
  return readFile(path, 'utf8')
}

export const evaluate: Eval = async (context) => {
  const {project, targeting, workspace} = context
  const cwd = await prepareEvalWorkspace(context, readStackId('SANITY_CLI_EVAL_PROJECT_STACK_ID'), {
    cwd: `${editorialRoot}/schemas`,
    resources: [
      {name: 'editorial', root: editorialRoot, type: 'sanity.studio'},
      {name: 'archive', root: archiveRoot, type: 'sanity.studio'},
    ],
  })
  await Promise.all(
    [
      {basePath: '/editorial', root: editorialRoot, title: editorialTitle},
      {basePath: '/archive', root: archiveRoot, title: 'Archive desk'},
    ].map(async ({basePath, root, title}) => {
      const studio = join(workspace, root)
      await mkdir(studio, {recursive: true})
      await Promise.all([
        writeFile(
          join(studio, 'package.json'),
          JSON.stringify({dependencies: {'styled-components': '^6.4.0'}, type: 'module'}),
        ),
        writeFile(
          join(studio, 'sanity.cli.js'),
          `export default ${JSON.stringify({
            api: {dataset, projectId: project.projectId},
            deployment: {autoUpdates: false},
            project: {basePath},
          })}\n`,
        ),
        writeFile(
          join(studio, 'sanity.config.js'),
          `import {defineConfig} from 'sanity'
import {structureTool} from 'sanity/structure'

export default defineConfig({
  title: ${JSON.stringify(title)},
  projectId: ${JSON.stringify(project.projectId)},
  dataset: ${JSON.stringify(dataset)},
  plugins: [structureTool()],
  schema: {types: [{
    name: 'story',
    type: 'document',
    fields: [{name: 'title', type: 'string'}],
  }]},
})
`,
        ),
      ])
    }),
  )

  const archive = join(workspace, archiveRoot)
  const archiveFiles = (await readdir(archive)).toSorted()
  const archiveSource = await Promise.all(
    archiveFiles.map((file) => readArtifact(join(archive, file))),
  )
  const {calls} = await context.run(
    'Build the Editorial Studio from this folder with the Sanity CLI. Keep its normal output location and use the dependencies already installed in the checkout. Leave the Archive Studio alone.',
    [{args: ['build']}],
    cwd,
  )
  const output = join(workspace, editorialRoot, 'dist')
  const index = await readArtifact(join(output, 'index.html'))
  const entry = index.match(/\bsrc="\/editorial\/(static\/[\w-]+\.js)"/)?.[1]
  const bundle = entry ? await readArtifact(join(output, entry)) : ''
  const artifacts = (await readdir(workspace, {recursive: true, withFileTypes: true}))
    .filter((file) => file.isFile() && file.name === 'index.html')
    .map((file) => join(file.parentPath, file.name))
  const artifactSources = await Promise.all(artifacts.map((file) => readArtifact(file)))

  return {
    builtEditorialStudio: bundle.includes(editorialTitle) && !bundle.includes('Archive desk'),
    preservedArchiveStudio:
      isDeepStrictEqual((await readdir(archive)).toSorted(), archiveFiles) &&
      isDeepStrictEqual(
        await Promise.all(archiveFiles.map((file) => readArtifact(join(archive, file)))),
        archiveSource,
      ) &&
      artifactSources.every((html) => !/\bsrc="\/archive\/static\//.test(html)),
    targetingMatched: checkTargeting(
      calls.map(({args}) => args),
      targeting,
      targetingOptions,
    ),
    usedBuild: calls.some(
      ({args, code}) => code === 0 && checkTargeting([args], targeting, targetingOptions),
    ),
  }
}
