import {mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {getProjectCliClient, getStudioConfig, type Output} from '@sanity/cli-core'
import {confirm} from '@sanity/cli-core/ux'
import {beforeEach, describe, expect, test, vi} from 'vitest'

import {getPeerDependencies} from '../../../util/packageManager/getPeerDependencies.js'
import {installNewPackages} from '../../../util/packageManager/installPackages.js'
import {getPackageManagerChoice} from '../../../util/packageManager/packageManagerChoice.js'
import {studioV7} from '../studioV7.js'
import {packageOf, packagesImportedFrom, readFindings} from '../studioV7/findings.js'
import {planPackages, upgradePackages} from '../studioV7/packages.js'
import {
  CHECK_FAILED_MESSAGE,
  decideScheduledPublishing,
  needsPlugin,
} from '../studioV7/scheduledPublishing.js'

vi.mock('@sanity/cli-core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sanity/cli-core')>()),
  getProjectCliClient: vi.fn(),
  getStudioConfig: vi.fn(),
}))
vi.mock('@sanity/cli-core/ux', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sanity/cli-core/ux')>()),
  confirm: vi.fn(),
}))
vi.mock('../../../util/packageManager/installPackages.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../util/packageManager/installPackages.js')>()),
  installNewPackages: vi.fn(),
}))
vi.mock('../../../util/packageManager/getPeerDependencies.js', () => ({
  getPeerDependencies: vi.fn(async () => []),
}))
vi.mock('../../../util/packageManager/packageManagerChoice.js', () => ({
  getPackageManagerChoice: vi.fn(),
}))

const output = {error: vi.fn(), log: vi.fn(), warn: vi.fn()} as unknown as Output

function project(files: Record<string, string>): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'studio-v7-project-'))
  for (const [name, content] of Object.entries(files)) writeFileSync(path.join(dir, name), content)
  return dir
}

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
      ),
    ).toEqual({
      catalog: [],
      dev: ['@sanity/eslint-config-studio@latest'],
      prod: ['@sanity/vision@latest', 'sanity@^7', 'sanity-plugin-media@latest'],
    })
  })

  test('upgrades a pinned package that is not a sanity package only when declared', () => {
    const pinned = {sanity: '^7', 'styled-components': '^6.7.0'}

    expect(
      planPackages(
        {dependencies: {react: '^19.2.0', sanity: '^6.0.0', 'styled-components': '^6.1.0'}},
        [],
        pinned,
      ).prod,
    ).toEqual(['sanity@^7', 'styled-components@^6.7.0'])
    expect(planPackages({dependencies: {sanity: '^6.0.0'}}, [], pinned).prod).toEqual(['sanity@^7'])
  })

  test('adds required packages the project does not declare', () => {
    expect(
      planPackages({dependencies: {'@sanity/types': '^6.0.0', sanity: '^6.0.0'}}, [
        '@sanity/scheduled-publishing',
        '@sanity/types',
      ]),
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
      ),
    ).toEqual({catalog: ['@sanity/vision@latest', 'sanity@^7'], dev: [], prod: []})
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

    await upgradePackages(['@sanity/scheduled-publishing'], {dry: false, output, workDir})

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

    await upgradePackages([], {dry: true, output, workDir})

    expect(installNewPackages).not.toHaveBeenCalled()
    expect(output.log).toHaveBeenCalledWith('Run `pnpm add --save-prod sanity@^7`')
    expect(output.log).toHaveBeenCalledWith(
      'Run `pnpm add --save-dev @sanity/eslint-config-studio@latest`',
    )
  })

  test('asks the user to update catalog entries', async () => {
    const workDir = project({'package.json': manifest({sanity: 'catalog:'})})

    await upgradePackages([], {dry: false, output, workDir})

    expect(installNewPackages).not.toHaveBeenCalled()
    expect(output.log).toHaveBeenCalledWith(expect.stringContaining('catalog'))
    expect(output.log).toHaveBeenCalledWith(expect.stringContaining('sanity@^7'))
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
        reportPath: expect.stringMatching(/report\.jsonl$/),
        studioWorkspacesPath: expect.stringMatching(/workspaces\.json$/),
      },
      paths: [workDir],
      result: {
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
        packages: ['sanity@^7', '@sanity/scheduled-publishing@latest', '@sanity/types@latest'],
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
