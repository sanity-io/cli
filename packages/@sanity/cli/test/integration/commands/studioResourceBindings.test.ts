import {mkdir, readFile, rm, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {getStudioConfig} from '@sanity/cli-core'
import {testCommand, testFixture} from '@sanity/cli-test'
import {beforeEach, describe, expect, test, vi} from 'vitest'

import {ExtractManifestCommand} from '../../../src/commands/manifest/extract.js'
import {withBlueprintResourceBindings} from '../../../src/util/withBlueprintResourceBindings.js'

const {getDeployedStack} = vi.hoisted(() => ({
  getDeployedStack: vi.fn(),
}))
vi.mock('../../../src/services/blueprints.js', () => ({getDeployedStack}))

const projectId = 'abcd1234'
const dataset = 'published'
const cliConfigFile = 'sanity.cli.ts'
const linkFile = '.sanity/blueprint.config.json'
const blueprintFile = 'sanity.blueprint.json'
const studioDeclaration = {name: 'studio', root: '.', type: 'sanity.studio'}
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
    writeFile(join(path, blueprintFile), JSON.stringify({resources: [studioDeclaration]})),
    writeFile(join(path, linkFile), JSON.stringify({projectId, stackId})),
    writeFile(join(path, 'bindings.ts'), bindingsSource),
    writeFile(join(path, 'sanity.config.ts'), configSource),
  ])
  return path
}

describe('Studio resource bindings', {timeout: 60_000}, () => {
  let cwd: string

  beforeEach(async () => {
    getDeployedStack.mockReset().mockResolvedValue(deployedStack(projectId, dataset))
    cwd = await createStudio('ST-first')
    process.chdir(cwd)
  })

  test('writes the deployed project ID and dataset into the manifest', async () => {
    const {error} = await testCommand(ExtractManifestCommand, ['--path', './manifest'])

    if (error) throw error
    const manifest = JSON.parse(
      await readFile(join(cwd, 'manifest', 'create-manifest.json'), 'utf8'),
    )
    expect(manifest.workspaces).toEqual([expect.objectContaining({dataset, projectId})])
  })

  test('resolves each Studio against its own Stack during concurrent reads', async () => {
    const otherCwd = await createStudio('ST-second')
    getDeployedStack.mockImplementation(async ({stackId}) =>
      stackId === 'ST-second'
        ? deployedStack('wxyz6789', 'staging')
        : deployedStack(projectId, dataset),
    )

    const result = await Promise.all(
      [cwd, otherCwd].map((workDir) =>
        withBlueprintResourceBindings({workDir}, () =>
          getStudioConfig(workDir, {resolvePlugins: false}),
        ),
      ),
    )

    expect(result).toEqual([
      expect.objectContaining({dataset, projectId}),
      expect.objectContaining({dataset: 'staging', projectId: 'wxyz6789'}),
    ])
  })
})
