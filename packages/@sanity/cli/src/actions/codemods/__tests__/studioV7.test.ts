import {mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {
  getLocalPackageVersion,
  getProjectCliClient,
  getStudioConfig,
  type Output,
} from '@sanity/cli-core'
import {confirm} from '@sanity/cli-core/ux'
import {getLatestVersion} from 'get-latest-version'
import {beforeEach, describe, expect, test, vi} from 'vitest'

import {getPeerDependencies} from '../../../util/packageManager/getPeerDependencies.js'
import {
  installDeclaredPackages,
  installNewPackages,
} from '../../../util/packageManager/installPackages.js'
import {getPackageManagerChoice} from '../../../util/packageManager/packageManagerChoice.js'
import {studioV7} from '../studioV7.js'
import {packageOf, packagesImportedFrom, readFindings} from '../studioV7/findings.js'
import {findMajorUpgrades, isBreaking, unaccepted} from '../studioV7/majorUpgrades.js'
import {planPackages, upgradePackages} from '../studioV7/packages.js'
import {
  CHECK_FAILED_MESSAGE,
  decideScheduledPublishing,
  needsPlugin,
} from '../studioV7/scheduledPublishing.js'

vi.mock('@sanity/cli-core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sanity/cli-core')>()),
  getLocalPackageVersion: vi.fn(async () => null),
  getProjectCliClient: vi.fn(),
  getStudioConfig: vi.fn(),
}))
vi.mock('@sanity/cli-core/ux', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sanity/cli-core/ux')>()),
  confirm: vi.fn(),
}))
vi.mock('../../../util/packageManager/installPackages.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../util/packageManager/installPackages.js')>()),
  installDeclaredPackages: vi.fn(),
  installNewPackages: vi.fn(),
}))
vi.mock('../../../util/packageManager/getPeerDependencies.js', () => ({
  getPeerDependencies: vi.fn(async () => []),
}))
vi.mock('get-latest-version', () => ({getLatestVersion: vi.fn()}))
vi.mock('../../../util/packageManager/packageManagerChoice.js', () => ({
  getPackageManagerChoice: vi.fn(),
}))

const output = {error: vi.fn(), log: vi.fn(), warn: vi.fn()} as unknown as Output

function project(files: Record<string, string>): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'studio-v7-project-'))
  for (const [name, content] of Object.entries(files)) writeFileSync(path.join(dir, name), content)
  return dir
}

function installed(workDir: string, name: string, version: string) {
  const dir = path.join(workDir, 'node_modules', name)
  mkdirSync(dir, {recursive: true})
  writeFileSync(path.join(dir, 'package.json'), JSON.stringify({name, version}))
}

const pinned = {sanity: '^7'}

const manifest = (dependencies: Record<string, string>, devDependencies = {}) =>
  JSON.stringify({dependencies, devDependencies})

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getPackageManagerChoice).mockResolvedValue({chosen: 'pnpm'})
})

describe('planPackages', () => {
  test('pins sanity and upgrades every other sanity package to latest, keeping dev dependencies dev', () => {
    expect(
      planPackages(
        {
          dependencies: {
            '@sanity/vision': '^6.27.0',
            react: '^19.2.0',
            sanity: '^6.27.0',
            'sanity-plugin-media': '^4.0.0',
          },
          devDependencies: {'@sanity/eslint-config-studio': '^5.0.0', typescript: '^5.9.0'},
        },
        [],
        pinned,
      ),
    ).toEqual({
      catalog: [],
      dev: ['@sanity/eslint-config-studio@latest'],
      prod: ['@sanity/vision@latest', 'sanity@^7', 'sanity-plugin-media@latest'],
    })
  })

  test('upgrades a pinned package that is not a sanity package only when declared', () => {
    const withPeer = {sanity: '^7', 'styled-components': '^6.7.0'}

    expect(
      planPackages(
        {dependencies: {react: '^19.2.0', sanity: '^6.0.0', 'styled-components': '^6.1.0'}},
        [],
        withPeer,
      ).prod,
    ).toEqual(['sanity@^7', 'styled-components@^6.7.0'])
    expect(planPackages({dependencies: {sanity: '^6.0.0'}}, [], withPeer).prod).toEqual([
      'sanity@^7',
    ])
  })

  test('pins packages released with sanity, and leaves ranges that already meet their pin', () => {
    const lockstep = {'@sanity/vision': '^7', react: '^19.3.1', sanity: '^7'}

    expect(
      planPackages(
        {dependencies: {'@sanity/vision': '^6.27.0', react: '^19.4.0', sanity: '^7.1.0'}},
        [],
        lockstep,
      ),
    ).toEqual({catalog: [], dev: [], prod: ['@sanity/vision@^7']})
  })

  test('adds required packages the project does not declare', () => {
    expect(
      planPackages(
        {dependencies: {'@sanity/types': '^6.0.0', sanity: '^6.0.0'}},
        ['@sanity/scheduled-publishing', '@sanity/types'],
        pinned,
      ),
    ).toEqual({
      catalog: [],
      dev: [],
      prod: ['@sanity/types@latest', 'sanity@^7', '@sanity/scheduled-publishing@latest'],
    })
  })

  test('lists catalog entries and skips local specifiers', () => {
    expect(
      planPackages(
        {
          dependencies: {
            '@sanity/local': 'workspace:*',
            '@sanity/vision': 'catalog:',
            'my-sanity-plugin': 'file:../plugin',
            sanity: 'catalog:studio',
          },
        },
        [],
        pinned,
      ),
    ).toEqual({catalog: ['@sanity/vision@latest', 'sanity@^7'], dev: [], prod: []})
  })
})

describe('the packages a project keeps', () => {
  test('leaves @sanity/ui and @sanity/icons as the project declares them, catalog entries too', () => {
    expect(
      planPackages(
        {
          dependencies: {'@sanity/icons': '^3.0.0', '@sanity/ui': '^2.0.0', sanity: '^6.27.0'},
          devDependencies: {'@sanity/ui': 'catalog:'},
        },
        [],
        pinned,
      ),
    ).toEqual({catalog: [], dev: [], prod: ['sanity@^7']})
  })

  test('still adds @sanity/ui when the migrated code needs it and the project lacks it', () => {
    expect(planPackages({dependencies: {sanity: '^6.27.0'}}, ['@sanity/ui'], pinned)).toEqual({
      catalog: [],
      dev: [],
      prod: ['sanity@^7', '@sanity/ui@latest'],
    })
  })

  test('says which version it keeps, and when the migrated code imports from it', async () => {
    const workDir = project({
      'package.json': manifest({'@sanity/icons': '^3.0.0', '@sanity/ui': '^2.0.0'}),
    })
    vi.mocked(getLocalPackageVersion).mockImplementation(async (name) =>
      name === '@sanity/ui' ? '2.16.2' : null,
    )

    const notes = await upgradePackages(['@sanity/ui'], {dry: true, output, pinned, workDir})

    expect(notes).toEqual([
      "Kept `@sanity/icons` at the version this project uses (^3.0.0). Studio v7 needs `@sanity/icons@^5.4.1`. Consider upgrading the project's direct dependency to 5.4.1, the lowest version in that range, to avoid installing another copy.",
      "Kept `@sanity/ui` at the version this project uses (2.16.2). Studio v7 needs `@sanity/ui@^4.4.16`. Consider upgrading the project's direct dependency to 4.4.16, the lowest version in that range, to avoid installing another copy. The migrated code now imports from `@sanity/ui`, so check that this version has what it imports.",
    ])
    expect(output.log).not.toHaveBeenCalledWith(expect.stringContaining('@sanity/ui@'))
    vi.mocked(getLocalPackageVersion).mockResolvedValue(null)
  })
})

/** A manifest that lists packages in both sections. */
const both = (dependencies: Record<string, string>, devDependencies: Record<string, string>) =>
  JSON.stringify({dependencies, devDependencies})

describe('a package listed as both a dependency and a dev dependency', () => {
  const workspace = `packages:
  - '.'
catalog:
  sanity: ^6.27.0
  react: ^19.3.1
catalogs:
  tools:
    sanity: ^6.27.0
`

  test('updates a catalog entry both sections use once, and keeps the rest of the file', async () => {
    const workDir = project({
      'package.json': both({sanity: 'catalog:'}, {sanity: 'catalog:'}),
      'pnpm-workspace.yaml': workspace,
    })

    const notes = await upgradePackages([], {dry: false, output, pinned, workDir})

    expect(readFileSync(path.join(workDir, 'pnpm-workspace.yaml'), 'utf8')).toBe(
      workspace.replace('  sanity: ^6.27.0\n  react', '  sanity: ^7\n  react'),
    )
    expect(notes).toEqual([
      'Updated the catalog in pnpm-workspace.yaml: `sanity` ^6.27.0 → ^7. Every package in the workspace that uses it from the catalog gets the new version.',
    ])
  })

  test.each([
    ['a plain range', '^6.27.0', '`^6.27.0`'],
    ['another catalog', 'catalog:tools', '`^6.27.0` from the `tools` catalog'],
  ])(
    'upgrades the dependencies entry when the dev one is %s, and says to remove it',
    async (_, dev, asks) => {
      const workDir = project({
        'package.json': both({sanity: 'catalog:'}, {sanity: dev}),
        'pnpm-workspace.yaml': workspace,
      })

      const notes = await upgradePackages([], {dry: false, output, pinned, workDir})

      const yaml = readFileSync(path.join(workDir, 'pnpm-workspace.yaml'), 'utf8')
      expect(yaml).toContain('catalog:\n  sanity: ^7\n  react: ^19.3.1\n')
      // The dev entry's own catalog stays as it was
      expect(yaml).toContain('  tools:\n    sanity: ^6.27.0\n')
      expect(notes).toContain(
        `\`sanity\` is listed in both \`dependencies\` and \`devDependencies\`. The codemod upgraded the \`dependencies\` entry and left \`devDependencies\`, which still asks for ${asks}: remove it from \`devDependencies\`.`,
      )
      expect(installNewPackages).not.toHaveBeenCalled()
    },
  )

  test('adds plain ranges in both sections once, to dependencies, so nothing moves', async () => {
    const workDir = project({'package.json': both({sanity: '^6.27.0'}, {sanity: '^6.27.0'})})

    const notes = await upgradePackages([], {dry: false, output, pinned, workDir})

    expect(installNewPackages).toHaveBeenCalledOnce()
    expect(installNewPackages).toHaveBeenCalledWith(
      expect.objectContaining({dev: false, packages: ['sanity@^7']}),
      expect.anything(),
    )
    expect(notes).toEqual([expect.stringContaining('is listed in both `dependencies` and')])
  })

  test('says nothing when the dev entry already has what v7 needs', () => {
    expect(
      planPackages(
        {dependencies: {sanity: '^6.27.0'}, devDependencies: {sanity: '^7.0.0'}},
        [],
        pinned,
      ),
    ).toEqual({
      catalog: [],
      dev: [],
      prod: ['sanity@^7'],
    })
  })
})

describe('upgradePackages', () => {
  test('holds back a package whose latest version needs peers the studio lacks', async () => {
    vi.mocked(getPeerDependencies).mockImplementation(async (spec) =>
      spec === 'next-sanity@latest' ? ['next@^16.0.0', 'sanity@^7.0.0'] : [],
    )
    const workDir = project({
      'package.json': manifest({
        '@sanity/presentation': '^1.0.0',
        next: '^15.0.0',
        'next-sanity': '^9.0.0',
        sanity: '^6.0.0',
        'sanity-plugin-media': '^3.0.0',
      }),
    })

    const notes = await upgradePackages([], {dry: false, output, workDir})

    expect(installNewPackages).toHaveBeenCalledWith(
      {dev: false, packageManager: 'pnpm', packages: ['sanity@^7', 'sanity-plugin-media@latest']},
      {output, workDir},
    )
    expect(notes).toEqual([
      expect.stringContaining("`@sanity/presentation` isn't needed on Studio v7"),
      expect.stringContaining(
        'Kept `next-sanity` as it is: its latest version needs `next@^16.0.0`',
      ),
    ])
  })

  test('reports when a held SvelteKit integration still installs Studio v6', async () => {
    vi.mocked(getPeerDependencies).mockImplementation(async (spec) =>
      spec === '@sanity/sveltekit@latest' ? ['@sveltejs/kit@^2.16.1'] : [],
    )
    const workDir = project({
      'package.json': manifest({
        '@sanity/sveltekit': '^2.2.0',
        '@sveltejs/kit': '^3',
        sanity: '^6',
      }),
    })
    const plugin = path.join(workDir, 'node_modules', '@sanity', 'sveltekit')
    mkdirSync(plugin, {recursive: true})
    writeFileSync(
      path.join(plugin, 'package.json'),
      JSON.stringify({
        dependencies: {sanity: '^6'},
        exports: {'.': {svelte: './dist/index.js', types: './dist/index.d.ts'}},
        name: '@sanity/sveltekit',
        peerDependencies: {'@sveltejs/kit': '^2.16.1'},
        version: '2.2.0',
      }),
    )

    const notes = await upgradePackages([], {dry: true, output, pinned, workDir})

    expect(notes).toEqual([
      expect.stringMatching(
        /^Studio v7 blocker:.*sanity@\^6.*@sveltejs\/kit@\^2\.16\.1.*@sanity\/sveltekit\/studio/,
      ),
    ])
    expect(notes[0]).toContain('The installed version declares the same peer requirements')
    expect(installNewPackages).not.toHaveBeenCalled()
  })

  test('adds packages at the root of a pnpm workspace', async () => {
    const workDir = project({
      'package.json': manifest({sanity: '^6.0.0'}),
      'pnpm-workspace.yaml': 'packages: []\n',
    })

    await upgradePackages([], {dry: false, output, workDir})

    expect(installNewPackages).toHaveBeenCalledWith(
      {dev: false, packageManager: 'pnpm', packages: ['sanity@^7'], workspaceRoot: true},
      {output, workDir},
    )
  })

  test('notes a locally linked package whose sanity peer range excludes v7', async () => {
    const workDir = project({
      'package.json': manifest({'my-plugin': 'workspace:*', sanity: '^6.0.0'}),
    })
    const plugin = mkdtempSync(path.join(tmpdir(), 'studio-v7-plugin-'))
    writeFileSync(
      path.join(plugin, 'package.json'),
      JSON.stringify({name: 'my-plugin', peerDependencies: {sanity: '^6'}}),
    )
    mkdirSync(path.join(workDir, 'node_modules'))
    symlinkSync(plugin, path.join(workDir, 'node_modules', 'my-plugin'))

    const notes = await upgradePackages([], {dry: true, output, workDir})

    expect(notes).toEqual([expect.stringContaining('`my-plugin`')])
    expect(notes[0]).toContain('declares `sanity` `^6` as a peer')
  })

  test('installs dependencies and dev dependencies separately', async () => {
    const workDir = project({
      'package.json': manifest({sanity: '^6.0.0'}, {'@sanity/eslint-config-studio': '^5.0.0'}),
    })

    await upgradePackages(['@sanity/scheduled-publishing'], {dry: false, output, pinned, workDir})

    expect(installNewPackages).toHaveBeenCalledWith(
      {
        dev: false,
        packageManager: 'pnpm',
        packages: ['sanity@^7', '@sanity/scheduled-publishing@latest'],
      },
      {output, workDir},
    )
    expect(installNewPackages).toHaveBeenCalledWith(
      {dev: true, packageManager: 'pnpm', packages: ['@sanity/eslint-config-studio@latest']},
      {output, workDir},
    )
  })

  test('lists the commands on a dry run', async () => {
    const workDir = project({
      'package.json': manifest({sanity: '^6.0.0'}, {'@sanity/eslint-config-studio': '^5.0.0'}),
    })

    await upgradePackages([], {dry: true, output, pinned, workDir})

    expect(installNewPackages).not.toHaveBeenCalled()
    expect(output.log).toHaveBeenCalledWith('Run `pnpm add --save-prod sanity@^7`')
    expect(output.log).toHaveBeenCalledWith(
      'Run `pnpm add --save-dev @sanity/eslint-config-studio@latest`',
    )
  })

  test('updates catalog entries where the catalog is defined, then installs', async () => {
    const workDir = project({
      'package.json': manifest({
        '@sanity/vision': 'catalog:',
        sanity: 'catalog:',
        'sanity-plugin-media': 'catalog:plugins',
      }),
      'pnpm-workspace.yaml': `packages:
  - '.'
catalog:
  # Studio
  sanity: '^6.27.0'
  '@sanity/vision': ^6.27.0
catalogs:
  plugins:
    sanity-plugin-media: "^4.0.0"
`,
    })
    vi.mocked(getLatestVersion as (name: string) => Promise<string | undefined>).mockResolvedValue(
      '4.2.0',
    )

    const notes = await upgradePackages([], {
      dry: false,
      output,
      pinned: {...pinned, '@sanity/vision': '^7'},
      workDir,
    })

    expect(readFileSync(path.join(workDir, 'pnpm-workspace.yaml'), 'utf8')).toBe(`packages:
  - '.'
catalog:
  # Studio
  sanity: '^7'
  '@sanity/vision': ^7
catalogs:
  plugins:
    sanity-plugin-media: "^4.2.0"
`)
    expect(notes).toEqual([
      'Updated the catalog in pnpm-workspace.yaml: `@sanity/vision` ^6.27.0 → ^7, `sanity` ^6.27.0 → ^7, `sanity-plugin-media` ^4.0.0 → ^4.2.0 (catalog `plugins`). Every package in the workspace that uses these from the catalog gets the new versions.',
    ])
    expect(installNewPackages).not.toHaveBeenCalled()
    expect(installDeclaredPackages).toHaveBeenCalledWith(workDir, 'pnpm', {output, workDir})
  })

  test('leaves a catalog that already has what v7 needs', async () => {
    const workDir = project({
      'package.json': manifest({sanity: 'catalog:'}),
      'pnpm-workspace.yaml': `catalog:\n  sanity: ^7.0.0\n`,
    })

    expect(await upgradePackages([], {dry: false, output, pinned, workDir})).toEqual([])
    expect(installDeclaredPackages).not.toHaveBeenCalled()
  })

  test.each([
    ['a pnpm catalog', 'pnpm-workspace.yaml', 'catalog:\n  sanity: ^7\n', {sanity: 'catalog:'}, {}],
    [
      'a named Yarn catalog',
      '.yarnrc.yml',
      'catalogs:\n  studio:\n    sanity: ^7\n',
      {sanity: 'catalog:studio'},
      {},
    ],
    [
      'a dev dependency',
      'pnpm-workspace.yaml',
      'catalog:\n  sanity: ^7\n',
      {},
      {sanity: 'catalog:'},
    ],
  ])('installs again when a failed run updated %s', async (_, file, catalog, prod, dev) => {
    const workDir = project({[file]: catalog, 'package.json': manifest(prod, dev)})
    installed(workDir, 'sanity', '6.28.2')

    await upgradePackages([], {dry: false, output, pinned, workDir})

    expect(readFileSync(path.join(workDir, file), 'utf8')).toBe(catalog)
    expect(installNewPackages).not.toHaveBeenCalled()
    expect(installDeclaredPackages).toHaveBeenCalledExactlyOnceWith(workDir, 'pnpm', {
      output,
      workDir,
    })
  })

  test('installs again when a failed run updated a bun catalog', async () => {
    vi.mocked(getPackageManagerChoice).mockResolvedValue({chosen: 'bun'})
    const packageJson = JSON.stringify({
      dependencies: {sanity: 'catalog:'},
      workspaces: {catalog: {sanity: '^7'}, packages: []},
    })
    const workDir = project({'package.json': packageJson})
    installed(workDir, 'sanity', '6.28.2')

    await upgradePackages([], {dry: false, output, pinned, workDir})

    expect(readFileSync(path.join(workDir, 'package.json'), 'utf8')).toBe(packageJson)
    expect(installDeclaredPackages).toHaveBeenCalledExactlyOnceWith(workDir, 'bun', {
      output,
      workDir,
    })
  })

  test.each([
    ['the installed version is in range', {sanity: '^7'}, {sanity: '7.1.0'}],
    ['a prerelease in range is installed', {sanity: '^7'}, {sanity: '7.0.0-next.1'}],
    [
      'only a package the codemod leaves alone is out of range',
      {'@sanity/ui': '^4.4.16', lodash: '^4.0.0', sanity: '^7'},
      {'@sanity/ui': '3.0.0', lodash: '3.0.0', sanity: '7.1.0'},
    ],
  ])('does not install a catalog again when %s', async (_, catalog, versions) => {
    const names = Object.keys(catalog)
    const workDir = project({
      'package.json': manifest(Object.fromEntries(names.map((name) => [name, 'catalog:']))),
      'pnpm-workspace.yaml': JSON.stringify({catalog}),
    })
    for (const [name, version] of Object.entries(versions)) installed(workDir, name, version)

    await upgradePackages([], {dry: false, output, pinned, workDir})

    expect(installNewPackages).not.toHaveBeenCalled()
    expect(installDeclaredPackages).not.toHaveBeenCalled()
  })

  test('does not install a catalog again for a kept package whose entry is a tag', async () => {
    vi.mocked(getPeerDependencies).mockResolvedValueOnce(['sanity@^6'])
    const workDir = project({
      'package.json': manifest({sanity: 'catalog:', 'sanity-plugin-media': 'catalog:'}),
      'pnpm-workspace.yaml': 'catalog:\n  sanity: ^7\n  sanity-plugin-media: next\n',
    })
    installed(workDir, 'sanity', '7.1.0')
    installed(workDir, 'sanity-plugin-media', '4.0.0')

    await upgradePackages([], {dry: false, output, pinned, workDir})

    expect(installDeclaredPackages).not.toHaveBeenCalled()
  })

  test('does not install a catalog again for a devDependencies entry it reports as extra', async () => {
    const workDir = project({
      'package.json': manifest({sanity: 'catalog:'}, {sanity: 'catalog:old'}),
      'pnpm-workspace.yaml': 'catalog:\n  sanity: ^7\ncatalogs:\n  old:\n    sanity: ^6\n',
    })
    installed(workDir, 'sanity', '7.1.0')

    await upgradePackages([], {dry: false, output, pinned, workDir})

    expect(installDeclaredPackages).not.toHaveBeenCalled()
  })

  test('lists the install a failed run left to do on a dry run', async () => {
    const workDir = project({
      'package.json': manifest({sanity: 'catalog:'}),
      'pnpm-workspace.yaml': 'catalog:\n  sanity: ^7\n',
    })
    installed(workDir, 'sanity', '6.28.2')

    const notes = await upgradePackages([], {dry: true, output, pinned, workDir})

    expect(notes).toEqual(["Run `pnpm install` to install the catalog's new versions."])
    expect(installDeclaredPackages).not.toHaveBeenCalled()
  })

  test('says what it would change on a dry run, and changes nothing', async () => {
    const yaml = `catalog:\n  sanity: ^6.27.0\n`
    const workDir = project({
      'package.json': manifest({sanity: 'catalog:'}),
      'pnpm-workspace.yaml': yaml,
    })

    const notes = await upgradePackages([], {dry: true, output, pinned, workDir})

    expect(readFileSync(path.join(workDir, 'pnpm-workspace.yaml'), 'utf8')).toBe(yaml)
    expect(notes[0]).toMatch(
      /^Would update the catalog in pnpm-workspace.yaml: `sanity` \^6.27.0 → \^7/,
    )
    expect(installDeclaredPackages).not.toHaveBeenCalled()
  })

  test('lists catalog entries it cannot find, for the user to update', async () => {
    const workDir = project({'package.json': manifest({sanity: 'catalog:'})})

    const notes = await upgradePackages([], {dry: false, output, pinned, workDir})

    expect(installNewPackages).not.toHaveBeenCalled()
    expect(notes).toEqual([
      "Update these in your package manager's catalog, then run its install command: sanity@^7",
    ])
  })
})

const getStudioConfigMock = vi.mocked(getStudioConfig)
const requestMock = vi.fn()

function workspaces(...list: Record<string, unknown>[]) {
  getStudioConfigMock.mockResolvedValue(
    list.map((workspace) => ({dataset: 'production', projectId: 'p1', ...workspace})) as never,
  )
}

const decide = ({
  answers = {},
  dry = false,
  interactive = false,
}: {answers?: Record<string, string>; dry?: boolean; interactive?: boolean} = {}) =>
  decideScheduledPublishing({answers, dry, interactive, output, workDir: '/studio'})

const decisions = (options: Record<string, string>) =>
  (
    JSON.parse(options.studioWorkspaces!) as {
      index: number
      name: string
      scheduledPublishing: {install: boolean}
    }[]
  ).map(({index, name, scheduledPublishing}) => ({
    index,
    install: scheduledPublishing.install,
    name,
  }))

describe('scheduled publishing per workspace', () => {
  beforeEach(() => {
    vi.mocked(getProjectCliClient).mockResolvedValue({request: requestMock} as never)
  })

  test('settles what the config says without looking anything up', async () => {
    workspaces(
      {name: 'on', plugins: [{name: 'x'}], scheduledPublishing: {enabled: true}},
      {name: 'off', plugins: [{name: 'x'}], scheduledPublishing: {enabled: false}},
      {name: 'bare', plugins: []},
      {name: 'plugin', plugins: [{name: 'x', plugins: [{name: '@sanity/scheduled-publishing'}]}]},
    )

    const {options, result, stop} = await decide()

    expect(result.workspaces.map(({install, name, reason}) => [name, install, reason])).toEqual([
      ['on', true, 'explicit'],
      ['off', false, 'switched-off'],
      ['bare', false, 'no-plugins'],
      ['plugin', false, 'has-plugin'],
    ])
    expect(decisions(options)).toEqual([
      {index: 0, install: true, name: 'on'},
      {index: 1, install: false, name: 'off'},
      {index: 2, install: false, name: 'bare'},
      {index: 3, install: false, name: 'plugin'},
    ])
    expect(result.suggestedOption).toBe('scheduled-publishing=on')
    expect(stop).toBeUndefined()
    expect(requestMock).not.toHaveBeenCalled()
  })

  test('looks up scheduled content once per project and dataset, as Studio does', async () => {
    workspaces(
      {name: 'a', plugins: [{name: 'x'}]},
      {name: 'b', plugins: [{name: 'x'}]},
      {dataset: 'staging', name: 'c', plugins: [{name: 'x'}]},
    )
    requestMock.mockImplementation(async ({url}: {url: string}) => ({
      schedules: url.includes('/production') ? [{id: 's'}] : [],
    }))

    const {result} = await decide()

    expect(result.workspaces.map(({install, reason}) => [install, reason])).toEqual([
      [true, 'scheduled-content'],
      [true, 'scheduled-content'],
      [false, 'no-scheduled-content'],
    ])
    expect(requestMock).toHaveBeenCalledTimes(2)
    expect(requestMock).toHaveBeenCalledWith(
      expect.objectContaining({
        tag: 'scheduled-publishing-used',
        url: '/schedules/p1/production?limit=1',
      }),
    )
    expect(getProjectCliClient).toHaveBeenCalledWith(
      expect.objectContaining({apiVersion: '2025-02-19', projectId: 'p1', requireUser: true}),
    )
  })

  test('looks up a workspace on another environment through its API host', async () => {
    workspaces({apiHost: 'https://api.sanity.work', name: 'staging', plugins: [{name: 'x'}]})
    requestMock.mockResolvedValue({schedules: []})

    await decide()

    expect(getProjectCliClient).toHaveBeenCalledWith(
      expect.objectContaining({apiHost: 'https://api.sanity.work'}),
    )
  })

  test('prints a table of every workspace before anything changes', async () => {
    workspaces({name: 'main', plugins: [{name: 'x'}], scheduledPublishing: {enabled: true}})

    await decide()

    const printed = vi.mocked(output.log).mock.calls.flat().join('\n')
    expect(printed).toContain('Workspace  Project  Dataset     Install  Why')
    expect(printed).toContain(
      'main       p1       production  yes      already explicitly switched on',
    )
  })

  test('asks per workspace when the lookup fails in an interactive run', async () => {
    workspaces({name: 'a', plugins: [{name: 'x'}]}, {name: 'b', plugins: [{name: 'x'}]})
    requestMock.mockRejectedValue(new Error('Unauthorized'))
    vi.mocked(confirm).mockResolvedValueOnce(true).mockResolvedValueOnce(false)

    const {result, stop} = await decide({interactive: true})

    expect(output.warn).toHaveBeenCalledWith(CHECK_FAILED_MESSAGE)
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(result.workspaces.map(({install, reason}) => [install, reason])).toEqual([
      [true, 'user-yes'],
      [false, 'user-no'],
    ])
    expect(result.checkError).toBe('Unauthorized')
    expect(stop).toBeUndefined()
  })

  test('stops a real run that cannot ask, saying what to pass', async () => {
    workspaces(
      {name: 'on', plugins: [{name: 'x'}], scheduledPublishing: {enabled: true}},
      {name: 'blog', plugins: [{name: 'x'}]},
    )
    requestMock.mockRejectedValue(new Error('offline'))

    const {result, stop} = await decide()

    expect(stop).toContain(CHECK_FAILED_MESSAGE)
    expect(stop).toContain('--option scheduled-publishing=on')
    expect(stop).toContain('`blog`')
    expect(result.questions).toEqual([
      {question: expect.stringContaining('`blog` workspace'), workspace: 'blog'},
    ])
    expect(confirm).not.toHaveBeenCalled()
  })

  test('reports undecided workspaces as questions on a dry run, and leaves them out', async () => {
    workspaces({name: 'blog', plugins: [{name: 'x'}]})
    requestMock.mockRejectedValue(new Error('offline'))

    const {options, result, stop} = await decide({dry: true})

    expect(stop).toBeUndefined()
    expect(result.workspaces[0]).toMatchObject({install: null, reason: 'check-failed'})
    expect(result.questions).toHaveLength(1)
    expect(decisions(options)).toEqual([{index: 0, install: false, name: 'blog'}])
  })

  test.each([
    ['all', [true, true]],
    ['yes', [true, true]],
    ['none', [false, false]],
    ['no', [false, false]],
    [' blog ', [false, true]],
  ])(
    'applies --option scheduled-publishing=%j as given, without looking anything up',
    async (value, expected) => {
      workspaces(
        {name: 'main', plugins: [{name: 'x'}], scheduledPublishing: {enabled: false}},
        {name: 'blog', plugins: []},
      )

      const {options, result} = await decide({answers: {'scheduled-publishing': value}})

      expect(decisions(options).map(({install}) => install)).toEqual(expected)
      expect(result.workspaces.every(({reason}) => reason === 'answer')).toBe(true)
      expect(requestMock).not.toHaveBeenCalled()
    },
  )

  test('warns about names no workspace has, and rejects an empty answer', async () => {
    workspaces({name: 'main', plugins: []})

    await decide({answers: {'scheduled-publishing': 'mian'}})

    expect(output.warn).toHaveBeenCalledWith(
      expect.stringContaining('No workspace is named `mian`'),
    )
    await expect(decide({answers: {'scheduled-publishing': ' '}})).rejects.toThrow('needs a value')
  })

  test('calls a lone unnamed workspace default, as Studio does', async () => {
    getStudioConfigMock.mockResolvedValue({
      dataset: 'production',
      plugins: [],
      projectId: 'p1',
      scheduledPublishing: {enabled: true},
    } as never)

    const {options} = await decide()

    expect(decisions(options)).toEqual([{index: 0, install: true, name: 'default'}])
  })

  describe('when the config cannot be loaded', () => {
    beforeEach(() => {
      getStudioConfigMock.mockRejectedValue(new Error('Cannot find module'))
    })

    test('takes the answer as given', async () => {
      const {options, stop} = await decide({answers: {'scheduled-publishing': 'no'}})

      expect(options).toEqual({scheduledPublishing: 'none'})
      expect(stop).toBeUndefined()
    })

    test('asks once in an interactive run', async () => {
      vi.mocked(confirm).mockResolvedValue(true)

      const {options} = await decide({interactive: true})

      expect(options).toEqual({scheduledPublishing: 'all'})
    })

    test('stops a real run that cannot ask', async () => {
      const {result, stop} = await decide()

      expect(stop).toContain('--option scheduled-publishing=')
      expect(result.configError).toBe('Cannot find module')
      expect(result.questions).toHaveLength(1)
    })
  })

  test('lists the options each workspace and its plugins set, for workspaces the transform cannot find', async () => {
    workspaces({
      beta: {comments: {v2: false}},
      name: 'main',
      plugins: [{name: 'x'}, {document: {unstable_comments: {enabled: false}}, name: 'y'}],
      scheduledPublishing: {enabled: true, inputDateTimeFormat: 'dd/MM/yyyy'},
      schema: {types: []},
      unstable_tasks: {enabled: false},
    })

    const {options} = await decide()

    expect(JSON.parse(options.studioWorkspaces!)).toEqual([
      {
        index: 0,
        name: 'main',
        paths: [
          'dataset',
          'projectId',
          'beta',
          'beta.comments',
          'beta.comments.v2',
          'name',
          'scheduledPublishing',
          'scheduledPublishing.enabled',
          'scheduledPublishing.inputDateTimeFormat',
          'unstable_tasks',
          'unstable_tasks.enabled',
        ],
        // A plugin that only sets its name has nothing to report
        plugins: [
          {
            name: 'y',
            paths: ['document', 'document.unstable_comments', 'document.unstable_comments.enabled'],
          },
        ],
        scheduledPublishing: {format: 'dd/MM/yyyy', install: true},
      },
    ])
  })

  test.each([
    [{studioWorkspaces: '[{"scheduledPublishing":{"install":false}}]'}, false],
    [{studioWorkspaces: '[{"scheduledPublishing":{"install":true}}]'}, true],
    [{scheduledPublishing: 'none'}, false],
    [{scheduledPublishing: 'blog'}, true],
  ])('needsPlugin(%j) is %s', async (options, expected) => {
    expect(await needsPlugin(options)).toBe(expected)
  })
})

describe('findings', () => {
  test.each([
    ['sanity/structure', 'sanity'],
    ['@sanity/client/csm', '@sanity/client'],
    ['@sanity/types', '@sanity/types'],
  ])('%s belongs to %s', (importPath, expected) => {
    expect(packageOf(importPath)).toBe(expected)
  })

  test('lists the packages moved and replaced exports come from, except sanity', () => {
    const base = {file: '/a.ts', from: 'sanity', line: 1, note: ''}
    expect(
      packagesImportedFrom([
        {...base, internal: false, name: 'A', to: '@sanity/types', type: 'moved'},
        {...base, internal: false, name: 'B', to: '@sanity/client/csm', type: 'moved'},
        {...base, internal: false, name: 'C', to: 'sanity/structure', type: 'moved'},
        {...base, name: 'D', to: '@sanity/types', toName: 'E', type: 'replaced'},
      ]),
    ).toEqual(['@sanity/client', '@sanity/types'])
  })

  test('reads a JSONL report, and nothing when there is none', async () => {
    const dir = project({
      'report.jsonl': `${JSON.stringify({type: 'removed-unused'})}\n${JSON.stringify({type: 'moved'})}\n`,
    })

    expect(await readFindings(path.join(dir, 'report.jsonl'))).toEqual([
      {type: 'removed-unused'},
      {type: 'moved'},
    ])
    expect(await readFindings(path.join(dir, 'missing.jsonl'))).toEqual([])
  })
})

describe('studio-v7 codemod', () => {
  test('passes the decisions and a report path to the transform', async () => {
    workspaces({name: 'main', plugins: [], scheduledPublishing: {enabled: true}})
    const workDir = project({'package.json': '{}'})

    const prepared = await studioV7.prepare!({
      answers: {},
      dry: false,
      interactive: false,
      json: false,
      output,
      workDir,
    })

    expect(prepared).toEqual({
      options: {
        iconPaths: JSON.stringify({[workDir]: true}),
        reportPath: expect.stringMatching(/report\.jsonl$/),
        studioWorkspacesPath: expect.stringMatching(/workspaces\.json$/),
      },
      paths: [workDir],
      result: {
        majorUpgrades: {packages: [], unchecked: []},
        scheduledPublishing: expect.objectContaining({
          suggestedOption: 'scheduled-publishing=main',
        }),
      },
    })
    // The loaded workspaces travel in a file, not on the transform's command line
    expect(readFileSync(prepared.options.studioWorkspacesPath!, 'utf8')).toBe(
      JSON.stringify([
        {
          index: 0,
          name: 'main',
          paths: [
            'dataset',
            'projectId',
            'name',
            'scheduledPublishing',
            'scheduledPublishing.enabled',
          ],
          plugins: [],
          scheduledPublishing: {install: true},
        },
      ]),
    )
  })

  test('tells the report which workspaces it could not check when the config does not load', async () => {
    getStudioConfigMock.mockRejectedValue(new Error('Cannot find module'))

    const prepared = await studioV7.prepare!({
      answers: {'scheduled-publishing': 'none'},
      dry: true,
      interactive: false,
      json: false,
      output,
      workDir: project({'package.json': '{}'}),
    })

    expect(prepared.options.configError).toBe('Cannot find module')
  })

  test('stops before changing anything when it cannot decide and cannot ask', async () => {
    workspaces({name: 'main', plugins: [{name: 'x'}]})
    vi.mocked(getProjectCliClient).mockRejectedValue(new Error('You must login first'))

    const prepared = await studioV7.prepare!({
      answers: {},
      dry: false,
      interactive: false,
      json: true,
      output,
      workDir: project({'package.json': '{}'}),
    })

    expect(prepared.stop).toContain(CHECK_FAILED_MESSAGE)
  })

  test('installs the plugin and the packages moved exports come from', async () => {
    const workDir = project({
      'package.json': manifest({sanity: '^6.0.0'}),
      'report.jsonl': `${JSON.stringify({file: '/a.ts', from: 'sanity', internal: false, line: 1, name: 'A', note: '', to: '@sanity/types', type: 'moved'})}\n`,
    })

    await studioV7.finalize!({
      dry: false,
      interactive: true,
      json: false,
      options: {reportPath: path.join(workDir, 'report.jsonl'), scheduledPublishing: 'all'},
      output,
      workDir,
    })

    expect(installNewPackages).toHaveBeenCalledWith(
      {
        dev: false,
        packageManager: 'pnpm',
        packages: [
          'sanity@^7',
          '@sanity/scheduled-publishing@latest',
          expect.stringMatching(/^@sanity\/types@/),
        ],
      },
      {output, workDir},
    )
  })

  test('refuses to run outside a studio', async () => {
    await expect(studioV7.verify!({workDir: project({'package.json': '{}'})})).rejects.toThrow(
      'Could not find `sanity`',
    )
  })
})

describe('major upgrades', () => {
  // The overload the codemod calls, rather than the last one, which `vi.mocked` picks
  const latestVersion = vi.mocked(getLatestVersion as (name: string) => Promise<string | undefined>)

  beforeEach(() => {
    vi.mocked(getLocalPackageVersion).mockResolvedValue(null)
  })

  test.each([
    ['2.1.0', '3.0.1', true],
    ['2.1.0', '2.9.0', false],
    ['0.4.2', '0.5.0', true],
    ['0.4.2', '0.4.9', false],
    ['3.0.0', '2.0.0', false],
    ['not a version', '3.0.0', false],
  ])('%s to %s breaks: %s', (from, to, breaking) => {
    expect(isBreaking(from, to)).toBe(breaking)
  })

  test('lists the packages going to latest across a major, from what is installed', async () => {
    const workDir = project({
      'package.json': manifest({
        '@sanity/context': '^2.0.0',
        sanity: '^6.27.0',
        'sanity-plugin-media': '^4.0.0',
      }),
    })
    vi.mocked(getLocalPackageVersion).mockImplementation(async (name) =>
      name === '@sanity/context' ? '2.1.0' : null,
    )
    latestVersion.mockImplementation(
      async (name) => ({'@sanity/context': '3.0.1', 'sanity-plugin-media': '4.2.0'})[name],
    )

    // `sanity` is pinned to ^7, the point of the upgrade, so it isn't looked up
    expect(await findMajorUpgrades(workDir)).toEqual({
      packages: [
        {
          from: '2.1.0',
          name: '@sanity/context',
          to: '3.0.1',
          url: 'https://www.npmjs.com/package/@sanity/context',
        },
      ],
      unchecked: [],
    })
    expect(getLatestVersion).not.toHaveBeenCalledWith('sanity')
  })

  test('offers a dependent major upgrade when its peer is upgrading in the same run', async () => {
    const workDir = project({
      'package.json': manifest({
        '@sanity/language-filter': '^5.0.0',
        sanity: '^6',
        'sanity-plugin-internationalized-array': '^5.3.9',
      }),
    })
    vi.mocked(getPeerDependencies).mockImplementation(async (spec) =>
      spec === 'sanity-plugin-internationalized-array@latest' ? ['@sanity/language-filter@^6'] : [],
    )
    latestVersion.mockImplementation(async (name) =>
      name === '@sanity/language-filter' ? '6.0.1' : '6.0.0',
    )

    expect((await findMajorUpgrades(workDir)).packages.map(({name, to}) => [name, to])).toEqual([
      ['@sanity/language-filter', '6.0.1'],
      ['sanity-plugin-internationalized-array', '6.0.0'],
    ])
    await upgradePackages([], {dry: false, output, pinned, workDir})
    expect(installNewPackages).toHaveBeenCalledWith(
      expect.objectContaining({
        packages: [
          '@sanity/language-filter@latest',
          'sanity@^7',
          'sanity-plugin-internationalized-array@latest',
        ],
      }),
      {output, workDir},
    )
  })

  test('uses the installed peer range if that peer is held back by another upgrade', async () => {
    const workDir = project({
      'package.json': manifest({
        sanity: '^6',
        'sanity-plugin-a': '^1',
        'sanity-plugin-b': '^1',
        'sanity-plugin-c': '^1',
      }),
    })
    vi.mocked(getPeerDependencies).mockImplementation(async (spec) => {
      if (spec === 'sanity-plugin-a@latest') return ['sanity-plugin-b@^1']
      if (spec === 'sanity-plugin-b@latest') return ['sanity-plugin-c@^1']
      return []
    })
    latestVersion.mockResolvedValue('2.0.0')

    expect((await findMajorUpgrades(workDir)).packages.map(({name}) => name)).toEqual([
      'sanity-plugin-a',
      'sanity-plugin-c',
    ])
  })

  test('counts a package it cannot look up as unchecked', async () => {
    const workDir = project({'package.json': manifest({'sanity-plugin-media': '^4.0.0'})})
    latestVersion.mockRejectedValue(new Error('offline'))

    expect(await findMajorUpgrades(workDir)).toEqual({
      packages: [],
      unchecked: ['sanity-plugin-media'],
    })
  })

  test('stops a real run before changing anything, and says what to update', async () => {
    workspaces({name: 'main', plugins: [], scheduledPublishing: {enabled: true}})
    const workDir = project({'package.json': manifest({'@sanity/context': '^2.0.0'})})
    latestVersion.mockResolvedValue('3.0.1')

    const prepared = await studioV7.prepare!({
      answers: {},
      dry: false,
      interactive: false,
      json: true,
      output,
      workDir,
    })

    expect(prepared.stop).toBe(
      [
        'Upgrading this package to its latest version crosses a major version, which can break more than Studio v7 compatibility:',
        '  @sanity/context 2.0.0 → 3.0.1 (https://www.npmjs.com/package/@sanity/context)',
        'Update it first, following its changelog, and install. Then run the codemod again.',
        "If a new version needs Studio v7, so it can't be installed first, make the changes its changelog describes, then pass --option major-upgrades=@sanity/context to let the codemod upgrade it with the rest.",
      ].join('\n'),
    )
    expect(prepared.result).toMatchObject({
      majorUpgrades: {packages: [{from: '2.0.0', name: '@sanity/context', to: '3.0.1'}]},
    })
  })

  test('upgrades the packages --option major-upgrades names', async () => {
    workspaces({name: 'main', plugins: [], scheduledPublishing: {enabled: true}})
    const workDir = project({'package.json': manifest({'@sanity/context': '^2.0.0'})})
    latestVersion.mockResolvedValue('3.0.1')

    const prepared = await studioV7.prepare!({
      answers: {'major-upgrades': '@sanity/context'},
      dry: false,
      interactive: false,
      json: true,
      output,
      workDir,
    })

    expect(prepared.stop).toBeUndefined()
  })

  test('suggests an option that keeps the packages already accepted', async () => {
    workspaces({name: 'main', plugins: [], scheduledPublishing: {enabled: true}})
    const workDir = project({
      'package.json': manifest({'@sanity/context': '^2.0.0', '@sanity/image-url': '^1.0.0'}),
    })
    latestVersion.mockResolvedValue('3.0.1')
    const prepare = (answer: string) =>
      studioV7.prepare!({
        answers: {'major-upgrades': answer},
        dry: false,
        interactive: false,
        json: true,
        output,
        workDir,
      })

    const {stop} = await prepare('@sanity/context')

    expect(stop).toContain('@sanity/image-url 1.0.0 → 3.0.1')
    expect(stop).not.toContain('@sanity/context 2.0.0 → 3.0.1')
    expect(stop).toContain('Update it first, following its changelog')
    const suggested = stop?.match(/--option major-upgrades=(\S+)/)?.[1]
    expect(suggested).toBe('@sanity/context,@sanity/image-url')
    expect((await prepare(suggested!)).stop).toBeUndefined()
  })

  test('accepts names, or all', () => {
    const packages = [
      {from: '2.0.0', name: 'a', to: '3.0.0', url: ''},
      {from: '1.0.0', name: 'b', to: '2.0.0', url: ''},
    ]

    expect(unaccepted(packages, undefined)).toEqual(packages)
    expect(unaccepted(packages, ' a , ')).toEqual([packages[1]])
    expect(unaccepted(packages, 'all')).toEqual([])
  })

  test('asks someone at a terminal whether to upgrade anyway, and goes on if they say yes', async () => {
    workspaces({name: 'main', plugins: [], scheduledPublishing: {enabled: true}})
    const workDir = project({'package.json': manifest({'@sanity/context': '^2.0.0'})})
    latestVersion.mockResolvedValue('3.0.1')
    vi.mocked(confirm).mockResolvedValue(true)

    const prepared = await studioV7.prepare!({
      answers: {},
      dry: false,
      interactive: true,
      json: false,
      output,
      workDir,
    })

    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        default: false,
        message: 'Upgrade it anyway, to try the new version and see what breaks?',
      }),
    )
    expect(prepared.stop).toBeUndefined()
    expect(JSON.parse(prepared.options.untriedUpgrades!)).toEqual([
      expect.objectContaining({name: '@sanity/context', to: '3.0.1'}),
    ])
  })

  test('stops when someone at a terminal says no', async () => {
    workspaces({name: 'main', plugins: [], scheduledPublishing: {enabled: true}})
    const workDir = project({'package.json': manifest({'@sanity/context': '^2.0.0'})})
    latestVersion.mockResolvedValue('3.0.1')
    vi.mocked(confirm).mockResolvedValue(false)

    const prepared = await studioV7.prepare!({
      answers: {},
      dry: false,
      interactive: true,
      json: false,
      output,
      workDir,
    })

    expect(prepared.stop).toContain('@sanity/context 2.0.0 → 3.0.1')
    expect(prepared.options.untriedUpgrades).toBeUndefined()
  })

  test('says in the report which packages were upgraded anyway, to test', async () => {
    const workDir = project({'package.json': manifest({'@sanity/context': '^2.0.0'})})

    const finalized = await studioV7.finalize!({
      dry: true,
      interactive: true,
      json: false,
      options: {
        reportPath: path.join(workDir, 'report.jsonl'),
        scheduledPublishing: 'none',
        untriedUpgrades: JSON.stringify([
          {
            from: '2.0.0',
            name: '@sanity/context',
            to: '3.0.1',
            url: 'https://www.npmjs.com/package/@sanity/context',
          },
        ]),
      },
      output,
      workDir,
    })

    expect(finalized).toMatchObject({
      result: {
        packages: [
          'Upgraded `@sanity/context` from 2.0.0 to 3.0.1, a major version, without going through its changelog. Test what uses it, and check its changes at https://www.npmjs.com/package/@sanity/context.',
        ],
      },
    })
  })

  test('lists them on a dry run without stopping', async () => {
    workspaces({name: 'main', plugins: [], scheduledPublishing: {enabled: true}})
    const workDir = project({'package.json': manifest({'@sanity/context': '^2.0.0'})})
    latestVersion.mockResolvedValue('3.0.1')

    const prepared = await studioV7.prepare!({
      answers: {},
      dry: true,
      interactive: false,
      json: true,
      output,
      workDir,
    })

    expect(prepared.stop).toBeUndefined()
    expect(prepared.result).toMatchObject({majorUpgrades: {packages: [{name: '@sanity/context'}]}})
  })
})
