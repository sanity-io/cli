import {mkdir, mkdtemp, rm, symlink, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {afterEach, beforeEach, expect, test} from 'vitest'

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

const outdated = (name: string) => ({name, peerDependencies: {sanity: '^6'}, version: '1.0.0'})

const link = (target: string, from: string) =>
  symlink(path.join(root, target), path.join(root, from), 'junction')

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

test('names a peer the lockfile kept at a version that excludes Studio v7', async () => {
  await write('package.json', {dependencies: {'i18n-plugin': '^7', sanity: '^7'}})
  await write('node_modules/sanity/package.json', {name: 'sanity', version: '7.1.0'})
  await write('node_modules/i18n-plugin/package.json', {
    dependencies: {'unversioned-plugin': '*'},
    name: 'i18n-plugin',
    peerDependencies: {'array-plugin': '^6', 'language-plugin': '^6', sanity: '^7'},
    version: '7.0.3',
  })
  await write('node_modules/i18n-plugin/node_modules/array-plugin/package.json', {
    dependencies: {'unversioned-plugin': '*'},
    name: 'array-plugin',
    peerDependencies: {'language-plugin': '^5', sanity: '^5 || ^6.0.0-0'},
    version: '5.3.12',
  })
  await write(
    'node_modules/i18n-plugin/node_modules/array-plugin/node_modules/language-plugin/package.json',
    {name: 'language-plugin', peerDependencies: {sanity: '^5 || ^6.0.0-0'}, version: '5.0.25'},
  )
  await write('node_modules/i18n-plugin/node_modules/language-plugin/package.json', {
    name: 'language-plugin',
    peerDependencies: {sanity: '^5 || ^6.0.0-0'},
    version: '5.0.25',
  })
  await write('node_modules/unversioned-plugin/package.json', {
    name: 'unversioned-plugin',
    peerDependencies: {sanity: '^6'},
  })

  expect(await installedStudioNotes(root, '^7')).toEqual([
    "Studio v7 blocker: the installed `array-plugin@5.3.12` requires `sanity@^5 || ^6.0.0-0` as a peer. It's installed for `i18n-plugin`, and the codemod only upgrades packages listed in `package.json`. If it's a peer dependency there, add a version that supports Studio v7 to `package.json`: updating the lockfile alone can keep the old one. If it isn't, or no version supports Studio v7, upgrade or replace `i18n-plugin`.",
    expect.stringMatching(
      /^Studio v7 blocker: the installed `language-plugin@5\.0\.25` .+ installed for `array-plugin`, `i18n-plugin`, .+ upgrade or replace `array-plugin`, `i18n-plugin`\.$/,
    ),
    expect.stringMatching(
      /`unversioned-plugin` requires .+ installed for `array-plugin`, `i18n-plugin`,/,
    ),
  ])
})

test('leaves workspace packages out, but not other linked or installed packages', async () => {
  await write('repo/package.json', {workspaces: ['apps/*', 'packages/*']})
  await write('repo/apps/studio/package.json', {dependencies: {kit: '*', sanity: '^7'}})
  await write('repo/node_modules/sanity/package.json', {name: 'sanity', version: '7.1.0'})
  await write('repo/packages/kit/package.json', {
    dependencies: {
      'copied-input': 'workspace:*',
      'linked-input': '*',
      'outside-input': 'link:../../../outside-input',
      'registry-input': '^1',
    },
    name: 'kit',
  })
  await write('repo/packages/copied-input/package.json', outdated('copied-input'))
  await write('repo/packages/linked-input/package.json', outdated('linked-input'))
  await write('outside-input/package.json', outdated('outside-input'))
  await write('repo/node_modules/copied-input/package.json', outdated('copied-input'))
  await write('repo/node_modules/registry-input/package.json', outdated('registry-input'))
  await link('repo/packages/kit', 'repo/node_modules/kit')
  await link('repo/packages/linked-input', 'repo/node_modules/linked-input')
  await link('outside-input', 'repo/node_modules/outside-input')

  expect(await installedStudioNotes(path.join(root, 'repo/apps/studio'), '^7')).toEqual([
    expect.stringContaining('the installed `outside-input@1.0.0` requires `sanity@^6`'),
    expect.stringContaining('the installed `registry-input@1.0.0` requires `sanity@^6`'),
  ])
})

test.each(['workspace:*', '^1'])(
  'leaves out a copy of a workspace package asked for as %s, even if a registry package reaches it first',
  async (specifier) => {
    await write('package.json', {workspaces: ['apps/*', 'packages/*']})
    await write('apps/studio/package.json', {
      dependencies: {first: '*', 'registry-plugin': '^1', sanity: '^7'},
    })
    await write('packages/first/package.json', {dependencies: {second: '*'}, name: 'first'})
    await write('packages/second/package.json', {dependencies: {third: '*'}, name: 'second'})
    await write('packages/third/package.json', {
      dependencies: {'copied-input': specifier, 'registry-input': '^1'},
      name: 'third',
    })
    await write('packages/copied-input/package.json', outdated('copied-input'))
    await write('node_modules/copied-input/package.json', outdated('copied-input'))
    await write('node_modules/registry-input/package.json', outdated('registry-input'))
    await write('node_modules/registry-plugin/package.json', {
      name: 'registry-plugin',
      peerDependencies: {'copied-input': '^1'},
    })
    await link('packages/first', 'node_modules/first')
    await link('packages/second', 'node_modules/second')
    await link('packages/third', 'node_modules/third')

    expect(await installedStudioNotes(path.join(root, 'apps/studio'), '^7')).toEqual([
      expect.stringContaining('the installed `registry-input@1.0.0` requires `sanity@^6`'),
    ])
  },
)

test('names an installed package that the note about its workspace does not cover', async () => {
  await write('package.json', {workspaces: ['apps/*', 'packages/*']})
  await write('apps/studio/package.json', {dependencies: {kit: '*', sanity: '^7'}})
  await write('packages/kit/package.json', {
    dependencies: {
      'built-input': 'workspace:*',
      'replaced-input': 'workspace:*',
      'symlinked-input': 'workspace:*',
    },
    name: 'kit',
  })
  await write('packages/built-input/package.json', {
    ...outdated('built-input'),
    peerDependencies: {sanity: '^6 || ^7'},
  })
  await write('node_modules/built-input/package.json', outdated('built-input'))
  await write('packages/replaced-input/package.json', {
    ...outdated('replaced-input'),
    version: '2.0.0',
  })
  await write('node_modules/replaced-input/package.json', outdated('replaced-input'))
  await write('elsewhere/symlinked-input/package.json', outdated('symlinked-input'))
  await link('elsewhere/symlinked-input', 'packages/symlinked-input')
  await link('elsewhere/symlinked-input', 'node_modules/symlinked-input')
  await link('packages/kit', 'node_modules/kit')

  const studio = path.join(root, 'apps/studio')
  expect(await workspaceStudioNotes(studio, '^7', undefined)).toEqual([
    expect.stringContaining('Workspace `packages/replaced-input/package.json`'),
  ])
  expect(await installedStudioNotes(studio, '^7')).toEqual([
    expect.stringContaining('the installed `built-input@1.0.0` requires `sanity@^6`'),
    expect.stringContaining('the installed `replaced-input@1.0.0` requires `sanity@^6`'),
    expect.stringContaining('the installed `symlinked-input@1.0.0` requires `sanity@^6`'),
  ])
})

test('leaves the project, packages it declares, and peer ranges that admit Studio v7, out', async () => {
  await write('package.json', {
    dependencies: {'declared-plugin': '^1', sanity: '^7'},
    name: 'project-plugin',
    peerDependencies: {sanity: '^6'},
  })
  await write('node_modules/sanity/package.json', {name: 'sanity', version: '7.1.0'})
  await write('node_modules/declared-plugin/package.json', {
    dependencies: {
      'any-plugin': '^1',
      'beta-plugin': '^1',
      'next-plugin': '^1',
      'odd-plugin': '^1',
    },
    name: 'declared-plugin',
    peerDependencies: {sanity: '^6'},
    version: '1.0.0',
  })
  await write('node_modules/any-plugin/package.json', {
    name: 'any-plugin',
    peerDependencies: {sanity: '*'},
    version: '1.0.0',
  })
  await write('node_modules/beta-plugin/package.json', {
    name: 'beta-plugin',
    peerDependencies: {sanity: '7.0.0-beta.1'},
    version: '1.0.0',
  })
  await write('node_modules/next-plugin/package.json', {
    name: 'next-plugin',
    peerDependencies: {'declared-plugin': '^1', sanity: '^6 || ^7.0.0-0'},
    version: '1.0.0',
  })
  await write('node_modules/odd-plugin/package.json', {
    name: 'odd-plugin',
    peerDependencies: {sanity: 'workspace:*'},
    version: '1.0.0',
  })

  await write('node_modules/next-plugin/node_modules/declared-plugin/package.json', {
    name: 'declared-plugin',
    peerDependencies: {sanity: '^6'},
    version: '1.0.0',
  })

  expect(await installedStudioNotes(root, '^7')).toEqual([])
})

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
