import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {afterEach, beforeEach, describe, expect, test} from 'vitest'

import {installedStudioNotes, workspaceStudioNotes} from '../studioV7/studioCopies.js'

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

describe('a project whose own manifest is named sanity', () => {
  beforeEach(async () => {
    await write('package.json', {
      dependencies: {dependency: '^1', sanity: '^7'},
      name: 'sanity',
      version: '1.0.0',
    })
    await write('node_modules/sanity/package.json', {name: 'sanity', version: '7.1.0'})
    await write('node_modules/dependency/package.json', {name: 'dependency', version: '1.0.0'})
  })

  test('does not report the project as an installed copy', async () => {
    expect(await installedStudioNotes(root)).toEqual([])
  })

  test('still reports an older copy nested in a dependency, by its path', async () => {
    await write('node_modules/dependency/package.json', {
      dependencies: {sanity: '^6'},
      name: 'dependency',
      version: '1.0.0',
    })
    await write('node_modules/dependency/node_modules/sanity/package.json', {
      name: 'sanity',
      version: '6.25.0',
    })

    const notes = await installedStudioNotes(root)

    expect(notes).toEqual([
      expect.stringContaining('`sanity@6.25.0` at `node_modules/dependency/node_modules/sanity`'),
    ])
  })

  test('never names an empty path', async () => {
    const notes = await installedStudioNotes(root)

    expect(notes.filter((note) => note.includes('at ``'))).toEqual([])
  })
})
