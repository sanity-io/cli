import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {exitCodes} from '@sanity/cli-core'
import {runWithCliExecutionContext} from '@sanity/cli-core/executionContext'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'

import {resolveStudioCommand} from '../resolveStudioCommand.js'

const command = {getCliConfig: vi.fn(), getProjectRoot: vi.fn()}
const cwd = process.cwd()
let blueprintPath: string
let repo: string

beforeEach(async () => {
  vi.clearAllMocks()
  vi.stubEnv('SANITY_STUDIO_SELECTOR_PROJECT', undefined)
  vi.stubEnv('SANITY_ACTIVE_ENV', undefined)
  vi.stubEnv('SANITY_CLI_BLUEPRINTS_ENABLED', undefined)
  repo = await mkdtemp(join(tmpdir(), 'sanity-studio-selector-'))
  process.chdir(repo)
  repo = process.cwd()
  blueprintPath = join(repo, 'sanity.blueprint.json')
  await mkdir(join(repo, '.git'))
  await writeFile(
    blueprintPath,
    JSON.stringify({
      resources: [
        {name: 'content', type: 'sanity.project'},
        {minify: false, name: 'editorial', root: './apps/blog', type: 'sanity.studio'},
        {minify: true, name: 'retail', root: './apps/shop', type: 'sanity.studio'},
      ],
    }),
  )
})

afterEach(async () => {
  process.chdir(cwd)
  vi.unstubAllEnvs()
  await rm(repo, {force: true, recursive: true})
})

function select(studioName: string, blueprints?: boolean) {
  return resolveStudioCommand({blueprints, command, commandId: 'build', studioName, warn: vi.fn()})
}

test.each([
  {from: '.', minify: false, name: 'editorial', project: 'aaaa1111', root: 'blog'},
  {from: 'apps/blog', minify: true, name: 'retail', project: 'bbbb2222', root: 'shop'},
])('uses $name configuration and its Studio root from $from', async (data) => {
  for (const [root, project] of [
    ['blog', 'aaaa1111'],
    ['shop', 'bbbb2222'],
  ]) {
    const directory = join(repo, 'apps', root)
    await mkdir(directory, {recursive: true})
    await Promise.all([
      writeFile(join(directory, 'sanity.config.js'), 'export default {}'),
      writeFile(
        join(directory, 'sanity.cli.ts'),
        'export default {api: {projectId: process.env.SANITY_STUDIO_SELECTOR_PROJECT}}',
      ),
      writeFile(join(directory, '.env.production'), `SANITY_STUDIO_SELECTOR_PROJECT=${project}`),
    ])
  }
  // This is deliberately different to catch loading the caller's .env.
  await writeFile(join(repo, '.env.production'), 'SANITY_STUDIO_SELECTOR_PROJECT=wrong123')

  process.chdir(join(repo, data.from))
  await expect(select(data.name)).resolves.toMatchObject({
    blueprintDirectory: repo,
    cliConfig: {api: {projectId: data.project}},
    mode: 'blueprints',
    studio: {minify: data.minify, name: data.name},
    workDir: join(repo, 'apps', data.root),
  })
  expect(command.getCliConfig).not.toHaveBeenCalled()
  expect(command.getProjectRoot).not.toHaveBeenCalled()
})

test.each(['unknown', 'content', './apps/blog'])('rejects a non-Studio name %s', async (name) => {
  await expect(select(name)).rejects.toMatchObject({
    message: expect.stringContaining(`"${name}" does not name a Studio resource`),
    oclif: {exit: exitCodes.USAGE_ERROR},
  })
})

test.each(['sanity.studio', 'sanity.project'])(
  'rejects a Studio name shared by another %s resource',
  async (type) => {
    await writeFile(
      blueprintPath,
      JSON.stringify({
        resources: [
          {name: 'editorial', root: 'first', type: 'sanity.studio'},
          {name: 'editorial', root: 'second', type},
        ],
      }),
    )

    await expect(select('editorial')).rejects.toMatchObject({
      message: expect.stringContaining('Give each resource a unique name'),
      oclif: {exit: exitCodes.USAGE_ERROR},
    })
  },
)

test('rejects the selector in Classic mode', async () => {
  await expect(select('editorial', false)).rejects.toMatchObject({
    message: expect.stringContaining('requires Blueprints mode'),
    oclif: {exit: exitCodes.USAGE_ERROR},
  })
})

test.each([undefined, true])(
  'respects a selected Studio env opt-out with explicit --blueprints %s',
  async (blueprints) => {
    const studio = join(repo, 'apps', 'blog')
    await mkdir(studio, {recursive: true})
    await Promise.all([
      writeFile(join(studio, 'sanity.config.js'), 'export default {}'),
      writeFile(join(studio, '.env.production'), 'SANITY_CLI_BLUEPRINTS_ENABLED=false'),
    ])

    if (blueprints) {
      await expect(select('editorial', blueprints)).resolves.toMatchObject({mode: 'blueprints'})
      return
    }
    await expect(select('editorial', blueprints)).rejects.toMatchObject({
      message: expect.stringContaining('requires Blueprints mode'),
      oclif: {exit: exitCodes.USAGE_ERROR},
    })
  },
)

test('reports a Studio root without a Studio config', async () => {
  await expect(select('editorial')).rejects.toMatchObject({
    message: expect.stringContaining('No Studio config found'),
    oclif: {exit: exitCodes.RUNTIME_ERROR},
  })
})

test.each([true, false])('reports a Studio root in another Blueprint (Git: %s)', async (git) => {
  if (!git) await rm(join(repo, '.git'), {recursive: true})
  const studio = join(repo, 'apps', 'blog')
  await mkdir(studio, {recursive: true})
  await Promise.all([
    writeFile(join(studio, 'sanity.config.js'), 'export default {}'),
    writeFile(join(studio, 'sanity.blueprint.json'), JSON.stringify({resources: []})),
  ])

  await expect(select('editorial')).rejects.toMatchObject({
    message: expect.stringContaining('outside the scope'),
    oclif: {exit: exitCodes.USAGE_ERROR},
  })
})

test('reports a missing Blueprint', async () => {
  await rm(blueprintPath)
  await expect(select('editorial')).rejects.toMatchObject({
    message: expect.stringContaining('No Blueprint found'),
    oclif: {exit: exitCodes.USAGE_ERROR},
  })
})

test('reports an unreadable Blueprint', async () => {
  await writeFile(blueprintPath, '{')
  await expect(select('editorial')).rejects.toMatchObject({
    message: expect.stringContaining('Could not load Blueprint'),
    oclif: {exit: exitCodes.RUNTIME_ERROR},
  })
})

test('does not discover Studios from the host filesystem', async () => {
  await expect(runWithCliExecutionContext({}, () => select('editorial'))).rejects.toMatchObject({
    message: expect.stringContaining('No Blueprint found'),
    oclif: {exit: exitCodes.USAGE_ERROR},
  })
})
