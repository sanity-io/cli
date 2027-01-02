import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {afterEach, beforeEach, describe, expect, test} from 'vitest'

import {
  installedStudioNotes,
  mismatchedStudioPackages,
  workspaceStudioNotes,
} from '../studioV7/studioCopies.js'

let root: string

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'studio-copies-'))
})

afterEach(async () => {
  await rm(root, {force: true, recursive: true})
})

async function write(relative: string, contents: unknown) {
  const file = path.join(root, relative)
  await mkdir(path.dirname(file), {recursive: true})
  await writeFile(file, JSON.stringify(contents))
}

const install = (name: string, version: string) =>
  write(`node_modules/${name}/package.json`, {name, version})

test.each(['npm', 'pnpm'])(
  'finds an older Studio in a %s workspace declared in package.json',
  async (manager) => {
    if (manager === 'pnpm') await write('pnpm-lock.yaml', {})
    await write('package.json', {workspaces: ['apps/*']})
    await write('apps/studio/package.json', {dependencies: {sanity: '^6'}})
    await write('apps/site/package.json', {dependencies: {sanity: '^6'}})
    await write('archive/site/package.json', {dependencies: {sanity: '^5'}})

    const notes = await workspaceStudioNotes(path.join(root, 'apps/studio'), '^7', undefined)
    expect(notes).toEqual([
      expect.stringContaining('Workspace `apps/site/package.json` still declares `sanity@^6`'),
    ])
  },
)

test('finds both nested and hoisted copies reached by installed packages', async () => {
  await write('package.json', {workspaces: ['apps/*']})
  await write('apps/studio/package.json', {
    dependencies: {'direct-plugin': '^1', 'nested-plugin': '^1', sanity: '^7'},
  })
  await write('node_modules/sanity/package.json', {name: 'sanity', version: '6.0.0'})
  await write('node_modules/direct-plugin/package.json', {
    name: 'direct-plugin',
    peerDependencies: {sanity: '*'},
  })
  await write('node_modules/nested-plugin/package.json', {
    dependencies: {dependency: '^1'},
    name: 'nested-plugin',
  })
  await write('node_modules/dependency/package.json', {
    dependencies: {sanity: '^6'},
    name: 'dependency',
  })
  await write('node_modules/dependency/node_modules/sanity/package.json', {
    name: 'sanity',
    version: '6.25.0',
  })
  await write('apps/studio/node_modules/sanity/package.json', {name: 'sanity', version: '7.1.0'})

  const notes = await installedStudioNotes(path.join(root, 'apps/studio'))
  expect(notes).toEqual([
    expect.stringContaining('`sanity@6.25.0`'),
    expect.stringContaining('`sanity@6.0.0`'),
  ])
})

describe('packages released with sanity', () => {
  const pinned = {
    '@sanity/types': '^7',
    '@sanity/vision': '^7',
    react: '^19.3.1',
    sanity: '^7',
  }
  test('names an installed package whose major differs from sanity', async () => {
    await install('sanity', '7.1.0')
    await install('@sanity/vision', '6.28.2')
    await install('@sanity/types', '7.1.0')

    expect(await mismatchedStudioPackages(root, pinned)).toEqual([
      'Installed `sanity@7.1.0` sits beside `@sanity/vision@6.28.2`, which is released with `sanity` and must share its major.',
    ])
  })

  test('names each mismatched package', async () => {
    await install('sanity', '7.1.0')
    await install('@sanity/types', '6.28.2')
    await install('@sanity/vision', '6.28.2')

    expect(await mismatchedStudioPackages(root, pinned)).toEqual([
      expect.stringContaining('`@sanity/types@6.28.2`'),
      expect.stringContaining('`@sanity/vision@6.28.2`'),
    ])
  })

  test('reports nothing when the majors match, prereleases included', async () => {
    await install('sanity', '7.0.0-next.1')
    await install('@sanity/vision', '7.1.0')

    expect(await mismatchedStudioPackages(root, pinned)).toEqual([])
  })

  test('ignores packages that are not released with sanity', async () => {
    await install('sanity', '7.1.0')
    await install('react', '18.3.1')

    expect(await mismatchedStudioPackages(root, pinned)).toEqual([])
  })

  test('reports nothing when sanity is not installed', async () => {
    await install('@sanity/vision', '6.28.2')

    expect(await mismatchedStudioPackages(root, pinned)).toEqual([])
  })

  test('reports nothing when the pinned versions do not include sanity', async () => {
    await install('sanity', '7.1.0')
    await install('@sanity/vision', '6.28.2')

    expect(await mismatchedStudioPackages(root, {'@sanity/vision': '^7'})).toEqual([])
  })
})
