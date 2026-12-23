import {mkdir, readFile, rm, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {mockApi, testCommand, testFixture} from '@sanity/cli-test'
import {beforeEach, describe, expect, test, vi} from 'vitest'

import {DeleteSchemaCommand} from '../../../../src/commands/schemas/delete.js'
import {ExtractSchemaCommand} from '../../../../src/commands/schemas/extract.js'
import {SchemaValidate} from '../../../../src/commands/schemas/validate.js'
import {SCHEMA_API_VERSION} from '../../../../src/services/schemas.js'

const getDeployedStack = vi.hoisted(() => vi.fn())
vi.mock('../../../../src/services/blueprints.js', () => ({getDeployedStack}))

describe('schema commands with Blueprint discovery', {timeout: 60_000}, () => {
  let cwd: string

  beforeEach(async () => {
    getDeployedStack.mockReset().mockResolvedValue({
      resources: [
        {externalId: 'abcd1234', name: 'project', type: 'sanity.project'},
        {externalId: 'abcd1234:production', name: 'dataset', type: 'sanity.project.dataset'},
      ],
    })

    cwd = await testFixture('basic-studio')
    process.chdir(cwd)

    await rm(join(cwd, 'sanity.cli.ts'))
    await writeFile(
      join(cwd, 'sanity.blueprint.ts'),
      "export default () => ({resources: [{type: 'sanity.studio', name: 'studio', root: '.'}]})",
    )
    await mkdir(join(cwd, '.sanity'), {recursive: true})
    await writeFile(
      join(cwd, '.sanity', 'blueprint.config.json'),
      JSON.stringify({projectId: 'abcd1234', stackId: 'st-1'}),
    )
    await writeFile(
      join(cwd, 'sanity.config.ts'),
      `import {resources} from '@sanity/blueprints/discovery'
import {defineConfig} from 'sanity'
const projectId = resources.project('project')
const dataset = resources.dataset('dataset')
if (projectId !== 'abcd1234' || dataset !== 'production') {
  throw new Error('Incorrect Blueprint resource bindings')
}
export default defineConfig({
  dataset,
  projectId,
  schema: {types: [{name: 'article', type: 'document', fields: [{name: 'title', type: 'string'}]}]},
})`,
    )
  })

  test('extracts a schema without a CLI config', async () => {
    const {error} = await testCommand(ExtractSchemaCommand)
    if (error) throw error

    const schema = await readFile(join(cwd, 'schema.json'), 'utf8')
    expect(JSON.parse(schema)).toEqual(
      expect.arrayContaining([expect.objectContaining({name: 'article'})]),
    )
    expect(getDeployedStack).toHaveBeenCalledOnce()
  })

  test('validates a schema with the deployed bindings', async () => {
    const {error, stdout} = await testCommand(SchemaValidate, ['--format', 'json'])
    if (error) throw error

    expect(JSON.parse(stdout)).toEqual([])
    expect(getDeployedStack).toHaveBeenCalledOnce()
  })

  test.each([
    {expectedProjects: ['abcd1234', 'wxyz6789'], flags: [], target: 'each workspace project'},
    {
      expectedProjects: ['test3456'],
      flags: ['--project', 'test3456'],
      target: 'the project override',
    },
  ])(
    'deletes from $target when workspaces share a dataset name',
    async ({expectedProjects, flags}) => {
      await writeFile(join(cwd, 'sanity.cli.ts'), "export default {api: {projectId: 'oldp1234'}}")
      await writeFile(
        join(cwd, 'sanity.config.ts'),
        `import {resources} from '@sanity/blueprints/discovery'
import {defineConfig} from 'sanity'
const dataset = resources.dataset('dataset')
export default defineConfig([
  {name: 'first', basePath: '/first', dataset, projectId: resources.project('project')},
  {name: 'second', basePath: '/second', dataset, projectId: 'wxyz6789'},
  {name: 'staging', basePath: '/staging', dataset: 'staging', projectId: 'wxyz6789'},
])`,
      )

      const schemaId = '_.schemas.first'
      const deletes = expectedProjects.map((projectId) => {
        const options = {
          apiVersion: SCHEMA_API_VERSION,
          uri: `/projects/${projectId}/datasets/production/schemas/${schemaId}`,
        }
        mockApi(options).reply(200, [{}])
        return mockApi({...options, method: 'delete'}).reply(200, {deleted: true})
      })

      const {error, stderr, stdout} = await testCommand(
        DeleteSchemaCommand,
        ['--yes', '--ids', schemaId, '--dataset', 'production', ...flags],
        {mocks: {token: 'test-token'}},
      )

      if (error) throw error
      for (const [index, projectId] of expectedProjects.entries()) {
        expect(deletes[index].isDone()).toBe(true)
        expect(stderr).toContain(`dataset "production" in project "${projectId}"`)
      }
      expect(stderr).not.toContain('oldp1234')
      expect(stderr).not.toContain('staging')
      expect(stderr).not.toContain('Failed to delete')
      expect(stdout).toContain('Successfully deleted 1/1 schemas')
    },
  )

  test('reports how to enable discovery when explicitly opted out', async () => {
    const {error} = await testCommand(SchemaValidate, ['--no-blueprints', '--format', 'json'])

    expect(error?.message).toContain('Rerun without `--no-blueprints`.')
    expect(getDeployedStack).not.toHaveBeenCalled()
  })

  test('uses the supplied config path to detect discovery', async () => {
    const config = await readFile(join(cwd, 'sanity.config.ts'), 'utf8')
    await writeFile(join(cwd, 'custom.config.ts'), config)
    await rm(join(cwd, 'sanity.config.ts'))

    const {error} = await testCommand(ExtractSchemaCommand, ['--config-path', 'custom.config.ts'])
    if (error) throw error

    expect(getDeployedStack).toHaveBeenCalledOnce()
  })

  test('reports how to link a Stack when discovery needs one', async () => {
    await rm(join(cwd, '.sanity', 'blueprint.config.json'))

    const {error} = await testCommand(SchemaValidate, ['--format', 'json'])

    expect(error?.message).toContain('No Stack is linked')
    expect(error?.message).toContain('sanity blueprints config --edit')
    expect(getDeployedStack).not.toHaveBeenCalled()
  })
})
