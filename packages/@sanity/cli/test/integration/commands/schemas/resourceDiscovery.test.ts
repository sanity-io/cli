import {mkdir, readFile, rm, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {testCommand, testFixture} from '@sanity/cli-test'
import {beforeEach, describe, expect, test, vi} from 'vitest'

import {ExtractSchemaCommand} from '../../../../src/commands/schemas/extract.js'
import {SchemaValidate} from '../../../../src/commands/schemas/validate.js'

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
