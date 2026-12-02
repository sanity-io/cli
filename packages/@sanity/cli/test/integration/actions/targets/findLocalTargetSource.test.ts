import {mkdir, mkdtemp, realpath, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {dirname, join} from 'node:path'

import {runWithCliExecutionContext} from '@sanity/cli-core/executionContext'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'

import {findLocalTargetSource} from '../../../../src/actions/targets/findLocalTargetSource.js'

let root: string
let app: string

beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), 'sanity-targets-')))
  app = join(root, 'packages', 'app')
  await mkdir(app, {recursive: true})
})

afterEach(async () => {
  vi.unstubAllEnvs()
  await rm(root, {force: true, recursive: true})
})

test('a project-only CLI config stops discovery before an outer Stack or sibling config', async () => {
  await writeFixture(root, '.sanity/blueprint.config.json', '{')
  await writeFixture(
    join(root, 'packages', 'sibling'),
    'sanity.cli.ts',
    'throw new Error("sibling")',
  )
  const path = await writeFixture(
    app,
    'sanity.cli.ts',
    'export default {api: {projectId: "inner"}}',
  )
  const cwd = join(app, 'src')
  await mkdir(cwd)

  await expect(findLocalTargetSource(cwd)).resolves.toMatchObject({
    cli: {path, projectId: 'inner'},
  })
})

test('ignores unrelated CLI and Studio settings and accepts a link at the Git root', async () => {
  await writeFixture(app, 'sanity.cli.js', 'export default {graphql: []}')
  await writeFixture(
    app,
    'sanity.config.ts',
    'throw new Error("Studio config should not be loaded")',
  )
  await mkdir(join(root, '.git'))
  await writeFixture(
    root,
    '.sanity/blueprint.config.json',
    '{"organizationId":"org-outer","stackId":"ST-outer"}',
  )

  await expect(findLocalTargetSource(app)).resolves.toEqual({
    blueprint: undefined,
    checkout: {
      directory: root,
      scopeId: 'org-outer',
      scopeType: 'organization',
      stackId: 'ST-outer',
    },
    cli: undefined,
  })
})

test('uses a worktree checkout root as the upper boundary', async () => {
  await writeFixture(root, 'sanity.cli.js', 'export default {api: {projectId: "outer"}}')
  await writeFixture(app, '.git', 'gitdir: /path/to/shared/git/metadata')
  const cwd = join(app, 'src')
  await mkdir(cwd)

  await expect(findLocalTargetSource(cwd)).resolves.toBeUndefined()
})

test('a nearer unlinked Blueprint stops discovery before an outer Stack', async () => {
  await writeFixture(
    root,
    '.sanity/blueprint.config.json',
    '{"projectId":"outer","stackId":"ST-outer"}',
  )
  const path = await writeFixture(
    app,
    'blueprint.json',
    '{"resources":[{"name":"posts","type":"sanity.project.dataset"}]}',
  )

  await expect(findLocalTargetSource(app)).resolves.toEqual({
    blueprint: {path},
    checkout: undefined,
    cli: undefined,
  })
})

test('uses a valid link without evaluating a local Blueprint when there are no CLI defaults', async () => {
  const path = await writeFixture(app, 'sanity.blueprint.ts', 'throw new Error("do not evaluate")')
  await writeFixture(
    app,
    '.sanity/blueprint.config.json',
    '{"projectId":"inner","stackId":"ST-inner"}',
  )

  await expect(findLocalTargetSource(app)).resolves.toMatchObject({
    blueprint: {path},
    checkout: {scopeId: 'inner', stackId: 'ST-inner'},
  })
})

test('validates a broken Stack link before loading a failing CLI config in the same directory', async () => {
  await writeFixture(app, 'sanity.cli.js', 'throw new Error("Do not load this config")')
  const path = await writeFixture(app, '.sanity/blueprint.config.json', '{')

  await expect(findLocalTargetSource(app)).rejects.toThrow(
    `Cannot read the Blueprint Stack link at \`${path}\`.`,
  )
})

test.each([
  {contents: '{}', issue: 'Set `stackId` and `projectId` or `organizationId`'},
  {contents: '{"stackId":"ST-local"}', issue: 'Set `projectId` or `organizationId`'},
  {contents: '{"projectId":"inner","stackId":" "}', issue: 'Set `stackId`'},
  {contents: '{', issue: 'Check that the file is readable and contains valid JSON.'},
])(
  'rejects an invalid Stack link ($contents) even with CLI defaults',
  async ({contents, issue}) => {
    await writeFixture(app, 'sanity.cli.ts', 'export default {api: {projectId: "inner"}}')
    const path = await writeFixture(app, '.sanity/blueprint.config.json', contents)

    await expect(findLocalTargetSource(app)).rejects.toThrow(path)
    await expect(findLocalTargetSource(app)).rejects.toThrow(issue)
  },
)

test('rejects a nearer dataset-only CLI config instead of using a parent project', async () => {
  await writeFixture(root, 'sanity.cli.ts', 'export default {api: {projectId: "outer"}}')
  const path = await writeFixture(app, 'sanity.cli.js', 'export default {api: {dataset: "test"}}')

  await expect(findLocalTargetSource(app)).rejects.toThrow(
    `The dataset in \`${path}\` needs a project ID.`,
  )
})

test('rejects an invalid execution directory', async () => {
  const path = join(app, 'missing')
  await expect(findLocalTargetSource(path)).rejects.toThrow(
    `Cannot read the execution directory \`${path}\`.`,
  )
})

test('does not inspect the host filesystem for embedded invocations', async () => {
  await writeFixture(app, '.sanity/blueprint.config.json', '{')

  await expect(
    runWithCliExecutionContext({}, () => findLocalTargetSource(app)),
  ).resolves.toBeUndefined()
})

async function writeFixture(directory: string, file: string, contents: string): Promise<string> {
  const path = join(directory, file)
  await mkdir(dirname(path), {recursive: true})
  await writeFile(path, contents)
  return path
}
