import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {exitCodes, getCliConfig} from '@sanity/cli-core'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'

import {resolveStudioCommand} from '../../../src/actions/targets/resolveStudioCommand.js'
import {injectProjectEnv} from '../../../src/util/projectEnv.js'

const previousDir = process.cwd()
let blueprintDirectory: string
let studioDir: string

beforeEach(async () => {
  for (const key of [
    'SANITY_ACTIVE_ENV',
    'STUDIO_SELECTOR_BOOTSTRAP',
    'STUDIO_SELECTOR_MINIFY',
    'STUDIO_SELECTOR_REQUIRED',
  ]) {
    vi.stubEnv(key, undefined)
  }
  const repo = await mkdtemp(join(tmpdir(), 'studio-selector-env-'))
  process.chdir(repo)
  blueprintDirectory = process.cwd()
  studioDir = join(blueprintDirectory, 'studios', 'blog')
  await mkdir(join(studioDir, '.sanity'), {recursive: true})
  await Promise.all([
    mkdir(join(blueprintDirectory, '.git')),
    mkdir(join(blueprintDirectory, '.sanity')),
    writeFile(
      join(blueprintDirectory, '.env.production'),
      'STUDIO_SELECTOR_BOOTSTRAP=studios/blog',
    ),
    writeFile(join(studioDir, '.env.production'), 'STUDIO_SELECTOR_MINIFY=true'),
    writeFile(join(studioDir, 'sanity.config.js'), 'export default {}'),
    writeFile(join(studioDir, 'sanity.cli.ts'), 'export default {}'),
  ])
  await Promise.all([
    writeFile(
      join(blueprintDirectory, '.sanity', 'blueprint.config.json'),
      JSON.stringify({projectId: 'aaaa1111', stackId: 'ST-declaring'}),
    ),
    writeFile(
      join(studioDir, '.sanity', 'blueprint.config.json'),
      JSON.stringify({projectId: 'bbbb2222', stackId: 'ST-studio'}),
    ),
    writeFile(
      join(blueprintDirectory, 'settings.mjs'),
      'export const minify = process.env.STUDIO_SELECTOR_MINIFY === "true"',
    ),
  ])
})

afterEach(async () => {
  process.chdir(previousDir)
  vi.unstubAllEnvs()
  await rm(blueprintDirectory, {force: true, recursive: true})
})

function select(studioName?: string) {
  return resolveStudioCommand({
    blueprints: undefined,
    command: {
      getCliConfig: () => getCliConfig(studioDir),
      getProjectRoot: () => Promise.resolve({directory: studioDir}),
    },
    commandId: 'build',
    studioName,
    warn: vi.fn(),
  })
}

test.each(['name', 'folder'])(
  'evaluates executable Blueprint settings selected by %s',
  async (strategy) => {
    await writeFile(
      join(blueprintDirectory, 'sanity.blueprint.mjs'),
      `
    import {minify} from './settings.mjs'
    const root = process.env.STUDIO_SELECTOR_BOOTSTRAP
    if (!root) throw new Error('missing bootstrap variable')
    export default () => ({resources: [{name: 'blog', minify, root, type: 'sanity.studio', vite: () => ({})}]})
  `,
    )

    const studioName = strategy === 'name' ? 'blog' : undefined
    if (strategy === 'folder') {
      process.chdir(studioDir)
      injectProjectEnv('production', 'build', studioDir, vi.fn())
    }

    await expect(select(studioName)).resolves.toMatchObject({
      blueprintDirectory,
      cliConfig: {vite: expect.any(Function)},
      mode: 'blueprints',
      studio: {minify: true, name: 'blog'},
      workDir: studioDir,
    })
    expect(process.env.STUDIO_SELECTOR_BOOTSTRAP).toBeUndefined()
  },
)

test('explains how to supply a variable required before Studio selection', async () => {
  await writeFile(
    join(blueprintDirectory, 'sanity.blueprint.mjs'),
    `
    if (!process.env.STUDIO_SELECTOR_REQUIRED) throw new Error('missing Studio variable')
    export default () => ({resources: [{name: 'blog', root: 'studios/blog', type: 'sanity.studio'}]})
  `,
  )
  await expect(select('blog')).rejects.toMatchObject({
    message: expect.stringMatching(
      /missing Studio variable[\s\S]*an \.env file beside the Blueprint/,
    ),
    oclif: {exit: exitCodes.RUNTIME_ERROR},
  })
})

test('fails if the selected root changes after loading the Studio environment', async () => {
  await writeFile(
    join(blueprintDirectory, 'sanity.blueprint.mjs'),
    `
    const root = process.env.STUDIO_SELECTOR_MINIFY === 'true' ? 'another' : 'studios/blog'
    export default () => ({resources: [{name: 'blog', root, type: 'sanity.studio'}]})
  `,
  )
  await expect(select('blog')).rejects.toMatchObject({
    message: expect.stringContaining('changed name or root'),
    oclif: {exit: exitCodes.RUNTIME_ERROR},
  })
})
