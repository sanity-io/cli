import {mkdir, readFile, rm, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {getStudioConfig} from '@sanity/cli-core'
import {mockApi, testCommand, testFixture} from '@sanity/cli-test'
import {beforeEach, describe, expect, test, vi} from 'vitest'

import {ValidateDocumentsCommand} from '../../../src/commands/documents/validate.js'
import {List as GraphQLList} from '../../../src/commands/graphql/list.js'
import {ManageCommand} from '../../../src/commands/manage.js'
import {ExtractManifestCommand} from '../../../src/commands/manifest/extract.js'
import {ExtractSchemaCommand} from '../../../src/commands/schemas/extract.js'
import {SchemaValidate} from '../../../src/commands/schemas/validate.js'
import {GRAPHQL_API_VERSION} from '../../../src/services/graphql.js'
import {withBlueprintResourceBindings} from '../../../src/util/withBlueprintResourceBindings.js'

const {getDeployedStack, promptForProject} = vi.hoisted(() => ({
  getDeployedStack: vi.fn(),
  promptForProject: vi.fn(),
}))
vi.mock('../../../src/prompts/promptForProject.js', () => ({promptForProject}))
vi.mock('../../../src/services/blueprints.js', () => ({getDeployedStack}))

const projectId = 'abcd1234'
const dataset = 'published'
const cliConfigFile = 'sanity.cli.ts'
const linkFile = '.sanity/blueprint.config.json'
const bindingsSource = `import {resources} from '@sanity/blueprints/discovery'
export const projectId = resources.project('demo-project')
export const dataset = resources.dataset('demo-dataset')
`
const configSource = `import {defineConfig} from 'sanity'
import {dataset, projectId} from './bindings'
export default defineConfig({
  dataset,
  projectId,
  schema: {types: [{name: 'article', type: 'document', fields: [{name: 'title', type: 'string'}]}]},
})
`

function deployedStack(project: string, targetDataset: string) {
  return {
    resources: [
      {externalId: project, name: 'demo-project', type: 'sanity.project'},
      {
        externalId: `${project}:${targetDataset}`,
        name: 'demo-dataset',
        type: 'sanity.project.dataset',
      },
    ],
  }
}

async function createStudio(stackId: string) {
  const path = await testFixture('basic-studio')
  await mkdir(join(path, '.sanity'), {recursive: true})
  await Promise.all([
    rm(join(path, cliConfigFile)),
    writeFile(join(path, linkFile), JSON.stringify({projectId, stackId})),
    writeFile(join(path, 'bindings.ts'), bindingsSource),
    writeFile(join(path, 'sanity.config.ts'), configSource),
  ])
  return path
}

describe('Studio resource bindings in classic commands', {timeout: 60_000}, () => {
  let cwd: string

  beforeEach(async () => {
    promptForProject.mockReset()
    getDeployedStack.mockReset().mockResolvedValue(deployedStack(projectId, dataset))
    cwd = await createStudio('ST-first')
    process.chdir(cwd)
  })

  test.each([
    {flags: [], source: 'the project root'},
    {flags: ['--config-path', 'custom.config.ts'], source: 'an explicit config path'},
  ])('extracts schema from $source without a CLI config', async ({flags}) => {
    if (flags.length > 0) {
      await rm(join(cwd, 'sanity.config.ts'))
      await writeFile(join(cwd, 'custom.config.ts'), configSource)
    }

    const {error} = await testCommand(ExtractSchemaCommand, flags)

    if (error) throw error
    const schema = JSON.parse(await readFile(join(cwd, 'schema.json'), 'utf8'))
    expect(schema).toEqual(expect.arrayContaining([expect.objectContaining({name: 'article'})]))
    expect(getDeployedStack).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({scopeId: projectId, stackId: 'ST-first'}),
    )
  })

  test('writes the deployed project ID and dataset into the manifest', async () => {
    const {error} = await testCommand(ExtractManifestCommand, ['--path', './manifest'])

    if (error) throw error
    const manifest = JSON.parse(
      await readFile(join(cwd, 'manifest', 'create-manifest.json'), 'utf8'),
    )
    expect(manifest.workspaces).toEqual([expect.objectContaining({dataset, projectId})])
  })

  test('prints the Dashboard URL from the Studio without a CLI config', async () => {
    const {error, stdout} = await testCommand(ManageCommand, ['--no-blueprints', '--print-url'])

    if (error) throw error
    expect(stdout.trim()).toMatch(new RegExp(`/manage/project/${projectId}$`))
  })

  test('lists GraphQL endpoints for the project from the Studio in classic mode', async () => {
    const request = mockApi({
      apiVersion: GRAPHQL_API_VERSION,
      projectId,
      uri: '/apis/graphql',
    }).reply(200, [])

    const {error, stdout} = await testCommand(GraphQLList, ['--no-blueprints'], {
      mocks: {token: 'test-token'},
    })

    if (error) throw error
    expect(request.isDone()).toBe(true)
    expect(stdout).toContain("This project doesn't have any GraphQL endpoints deployed.")
  })

  test('falls back to project selection when GraphQL list cannot resolve Studio bindings', async () => {
    await rm(join(cwd, linkFile))
    await writeFile(join(cwd, 'sanity.blueprint.json'), '{"resources":[]}')
    const selectedProject = 'wxyz6789'
    promptForProject.mockResolvedValue(selectedProject)
    const request = mockApi({
      apiVersion: GRAPHQL_API_VERSION,
      projectId: selectedProject,
      uri: '/apis/graphql',
    }).reply(200, [])

    const {error} = await testCommand(GraphQLList, ['--no-blueprints'], {
      mocks: {token: 'test-token'},
    })

    if (error) throw error
    expect(promptForProject).toHaveBeenCalledOnce()
    expect(request.isDone()).toBe(true)
  })

  test('validates a document through the streaming Studio worker', async () => {
    await writeFile(
      join(cwd, 'articles.ndjson'),
      JSON.stringify({_id: 'article-1', _type: 'article', title: 'A published article'}) + '\n',
    )

    const {error} = await testCommand(
      ValidateDocumentsCommand,
      ['--no-blueprints', '--file', 'articles.ndjson', '--format', 'ndjson'],
      {mocks: {token: 'test-token'}},
    )

    if (error) throw error
    expect(getDeployedStack).toHaveBeenCalledOnce()
  })

  test('validates a literal Studio config without reading the linked Stack', async () => {
    await writeFile(
      join(cwd, 'bindings.ts'),
      `export const projectId = '${projectId}'\nexport const dataset = '${dataset}'\n`,
    )

    const {error, stdout} = await testCommand(SchemaValidate, ['--format', 'json'])

    if (error) throw error
    expect(JSON.parse(stdout)).toEqual([])
    expect(getDeployedStack).not.toHaveBeenCalled()
  })

  test('reports how to link a Stack when an import needs one', async () => {
    await rm(join(cwd, linkFile))

    const {error} = await testCommand(SchemaValidate, ['--format', 'json'])

    expect(error?.message).toContain('No Stack is linked')
    expect(error?.message).toContain('sanity blueprints config --edit')
    expect(getDeployedStack).not.toHaveBeenCalled()
  })

  test('resolves each Studio against its own Stack during concurrent reads', async () => {
    const otherCwd = await createStudio('ST-second')
    getDeployedStack.mockImplementation(async ({stackId}) =>
      stackId === 'ST-second'
        ? deployedStack('wxyz6789', 'staging')
        : deployedStack(projectId, dataset),
    )

    const result = await withBlueprintResourceBindings(() =>
      Promise.all([
        getStudioConfig(cwd, {resolvePlugins: false}),
        getStudioConfig(otherCwd, {resolvePlugins: false}),
      ]),
    )

    expect(result).toEqual([
      expect.objectContaining({dataset, projectId}),
      expect.objectContaining({dataset: 'staging', projectId: 'wxyz6789'}),
    ])
  })
})
