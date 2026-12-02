import {mkdir, mkdtemp, realpath, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {dirname, join} from 'node:path'

import {runWithCliExecutionContext} from '@sanity/cli-core/executionContext'
import {captureOutput} from '@sanity/cli-test/test/oclif'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'

import {
  findLocalTargetSource,
  readBlueprintContentTargets,
} from '../../../../src/actions/targets/findLocalTargetSource.js'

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
    blueprint: {hasContentTargets: undefined, path},
    checkout: undefined,
    cli: undefined,
  })
})

test.each([
  {hasContentTargets: false, type: 'sanity.function.document'},
  {hasContentTargets: true, type: 'sanity.project.dataset'},
  {hasContentTargets: true, type: 'sanity.project'},
])(
  'classifies $type by resource type, ignoring incidental project IDs',
  async ({hasContentTargets, type}) => {
    const path = await writeFixture(
      app,
      'sanity.blueprint.json',
      JSON.stringify({resources: [{name: 'resource', project: 'inner', type}]}),
    )
    const cli = await writeFixture(
      app,
      'sanity.cli.js',
      'export default {api: {projectId: "inner"}}',
    )

    await expect(findLocalTargetSource(app)).resolves.toMatchObject({
      blueprint: {hasContentTargets, path},
      cli: {path: cli, projectId: 'inner'},
    })
  },
)

test('uses a valid link without evaluating a local Blueprint when there are no CLI defaults', async () => {
  const path = await writeFixture(app, 'sanity.blueprint.ts', 'throw new Error("do not evaluate")')
  await writeFixture(
    app,
    '.sanity/blueprint.config.json',
    '{"projectId":"inner","stackId":"ST-inner"}',
  )

  await expect(findLocalTargetSource(app)).resolves.toMatchObject({
    blueprint: {hasContentTargets: undefined, path},
    checkout: {scopeId: 'inner', stackId: 'ST-inner'},
  })
})

test('keeps Blueprint output and environment changes inside the inspection worker', async () => {
  vi.stubEnv('SANITY_BLUEPRINT_INSPECTION_TEST', 'original-value')
  await writeFixture(app, 'sanity.cli.js', 'export default {api: {projectId: "inner"}}')
  const path = await writeFixture(
    app,
    'sanity.blueprint.mjs',
    [
      'process.env.SANITY_BLUEPRINT_INSPECTION_TEST = "changed-value"',
      'console.log("Blueprint stdout marker")',
      'console.error("Blueprint stderr marker")',
      'export default () => ({resources: [{type: "sanity.project"}]})',
    ].join('\n'),
  )

  const {error, result, stderr, stdout} = await captureOutput(() => findLocalTargetSource(app))

  expect(error).toBeUndefined()
  expect(result).toMatchObject({blueprint: {hasContentTargets: true, path}})
  expect(process.env.SANITY_BLUEPRINT_INSPECTION_TEST).toBe('original-value')
  expect(stdout).not.toContain('Blueprint stdout marker')
  expect(stderr).not.toContain('Blueprint stderr marker')
})

test('accepts a CommonJS Blueprint in an ES module checkout when resolving CLI defaults', async () => {
  await writeFixture(app, 'package.json', '{"type":"module"}')
  await writeFixture(app, 'sanity.cli.js', 'export default {api: {projectId: "inner"}}')
  const path = await writeFixture(
    app,
    'sanity.blueprint.js',
    'module.exports = () => ({resources: [{name: "updates", type: "sanity.project.webhook"}]})',
  )

  await expect(findLocalTargetSource(app)).resolves.toMatchObject({
    blueprint: {hasContentTargets: false, path},
    cli: {projectId: 'inner'},
  })
})

test('uses CLI defaults after a slow webhook-only Blueprint loads', {timeout: 15_000}, async () => {
  await writeFixture(app, 'sanity.cli.js', 'export default {api: {projectId: "inner"}}')
  const path = await writeFixture(
    app,
    'sanity.blueprint.mjs',
    'Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 4200); export default () => ({resources: [{name: "updates", type: "sanity.project.webhook"}]})',
  )

  await expect(findLocalTargetSource(app)).resolves.toMatchObject({
    blueprint: {hasContentTargets: false, path},
    cli: {projectId: 'inner'},
  })
})

test('reports the timeout when Blueprint inspection stalls', async () => {
  const path = await writeFixture(
    app,
    'sanity.blueprint.mjs',
    'Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 12000); export default () => ({resources: []})',
  )
  vi.useFakeTimers()
  try {
    const assertion = expect(readBlueprintContentTargets(path)).rejects.toThrow(
      `Timed out after 10 seconds while inspecting the Blueprint at \`${path}\`.`,
    )
    vi.advanceTimersByTime(10_000)
    await assertion
  } finally {
    vi.useRealTimers()
  }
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
