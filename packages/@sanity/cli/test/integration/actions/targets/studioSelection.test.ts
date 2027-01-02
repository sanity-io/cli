import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {exitCodes, getCliConfig} from '@sanity/cli-core'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'

import {resolveStudioCommand} from '../../../../src/actions/targets/resolveStudioCommand.js'
import {prepareResourceBindings} from '../../../../src/server/resourceBindings.js'
import {getDeployedStack} from '../../../../src/services/blueprints.js'
import {injectProjectEnv} from '../../../../src/util/projectEnv.js'

vi.mock('../../../../src/services/blueprints.js', () => ({getDeployedStack: vi.fn()}))

const previousDir = process.cwd()
const localLinkPath = '.sanity/blueprint.config.json'
let blueprintDirectory: string
let studioDir: string

beforeEach(async () => {
  vi.mocked(getDeployedStack)
    .mockClear()
    .mockResolvedValue({
      id: 'ST-declaring',
      name: 'declaring',
      resources: [{externalId: 'aaaa1111', id: 'r-1', name: 'project', type: 'sanity.project'}],
      scopeId: 'aaaa1111',
      scopeType: 'project',
    })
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
    writeFile(
      join(studioDir, 'sanity.config.js'),
      'import {resources} from "@sanity/blueprints/discovery"; export default {projectId: resources.project("project")}',
    ),
    writeFile(join(studioDir, 'sanity.cli.ts'), 'export default {}'),
  ])
  await Promise.all([
    writeFile(
      join(blueprintDirectory, localLinkPath),
      JSON.stringify({projectId: 'aaaa1111', stackId: 'ST-declaring'}),
    ),
    writeFile(
      join(studioDir, localLinkPath),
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

function select(studioName?: string, warn = vi.fn()) {
  return resolveStudioCommand({
    blueprints: undefined,
    command: {
      getCliConfig: () => getCliConfig(studioDir),
      getProjectRoot: () => Promise.resolve({directory: studioDir}),
    },
    commandId: 'build',
    studioName,
    warn,
  })
}

test.each([
  {link: 'conflicting', repository: 'Git', strategy: 'name'},
  {link: 'conflicting', repository: 'Git', strategy: 'folder'},
  {link: 'matching', repository: 'Git', strategy: 'folder'},
  {link: 'absent', repository: 'Git', strategy: 'name'},
  {link: 'conflicting', repository: 'Git-less', strategy: 'name'},
])(
  'uses Blueprint settings and bindings selected by $strategy in a $repository workspace with a $link Studio link',
  async ({link, repository, strategy}) => {
    if (repository === 'Git-less') {
      await rm(join(blueprintDirectory, '.git'), {recursive: true})
      await writeFile(join(studioDir, 'package.json'), '{}')
    }
    if (link === 'absent') {
      await rm(join(studioDir, localLinkPath))
    } else if (link === 'matching') {
      await writeFile(
        join(studioDir, localLinkPath),
        JSON.stringify({projectId: 'aaaa1111', stackId: 'ST-declaring'}),
      )
    }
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

    const warn = vi.fn()
    const resolved = await select(studioName, warn)
    expect(resolved).toMatchObject({
      blueprintDirectory,
      cliConfig: {vite: expect.any(Function)},
      mode: 'blueprints',
      studio: {minify: true, name: 'blog'},
      workDir: studioDir,
    })
    expect(process.env.STUDIO_SELECTOR_BOOTSTRAP).toBeUndefined()
    expect(warn).not.toHaveBeenCalled()
    await prepareResourceBindings(resolved.workDir, {
      blueprintDirectory: resolved.blueprintDirectory,
      onStackResolved: resolved.onStackResolved,
    })
    expect(getDeployedStack).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({scopeId: 'aaaa1111', stackId: 'ST-declaring'}),
    )

    if (link === 'conflicting') {
      expect(warn).toHaveBeenCalledExactlyOnceWith(
        expect.stringContaining(
          "uses the Blueprint's Stack ST-declaring (project aaaa1111) and ignores Stack ST-studio (project bbbb2222)",
        ),
      )
      return
    }
    expect(warn).not.toHaveBeenCalled()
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
