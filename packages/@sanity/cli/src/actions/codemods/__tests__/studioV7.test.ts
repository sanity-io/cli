import {mkdtempSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {isInteractive, type Output} from '@sanity/cli-core'
import {confirm} from '@sanity/cli-core/ux'
import {beforeEach, describe, expect, test, vi} from 'vitest'

import {installNewPackages} from '../../../util/packageManager/installPackages.js'
import {getPackageManagerChoice} from '../../../util/packageManager/packageManagerChoice.js'
import {studioV7} from '../studioV7.js'
import {packageOf, packagesImportedFrom, readFindings} from '../studioV7/findings.js'
import {planPackages, upgradePackages} from '../studioV7/packages.js'
import {withPrerelease} from '../studioV7/prerelease.js'
import {askScheduledPublishing, usesScheduledPublishing} from '../studioV7/scheduledPublishing.js'

vi.mock('@sanity/cli-core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sanity/cli-core')>()),
  isInteractive: vi.fn(),
}))
vi.mock('@sanity/cli-core/ux', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sanity/cli-core/ux')>()),
  confirm: vi.fn(),
}))
vi.mock('../../../util/packageManager/installPackages.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../util/packageManager/installPackages.js')>()),
  installNewPackages: vi.fn(),
}))
vi.mock('../../../util/packageManager/packageManagerChoice.js', () => ({
  getPackageManagerChoice: vi.fn(),
}))
vi.mock('../studioV7/prerelease.js', () => ({
  PRERELEASE_TAG: 'next-major',
  withPrerelease: vi.fn(async (pinned: Record<string, string>) => ({...pinned})),
}))

const output = {error: vi.fn(), log: vi.fn(), warn: vi.fn()} as unknown as Output

function project(files: Record<string, string>): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'studio-v7-project-'))
  for (const [name, content] of Object.entries(files)) writeFileSync(path.join(dir, name), content)
  return dir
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

describe('upgradePackages', () => {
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

  test('installs the packages released with sanity at the v7 prerelease', async () => {
    const workDir = project({
      'package.json': manifest({'@sanity/vision': '^6.0.0', sanity: '^6.0.0'}),
    })
    const version = '7.0.0-next-major.20261204171805'
    vi.mocked(withPrerelease).mockResolvedValueOnce({'@sanity/vision': version, sanity: version})

    await upgradePackages([], {
      dry: false,
      output,
      pinned: {'@sanity/vision': '^7', sanity: '^7'},
      workDir,
    })

    expect(withPrerelease).toHaveBeenCalledWith({'@sanity/vision': '^7', sanity: '^7'}, [
      '@sanity/vision',
      'sanity',
    ])
    expect(installNewPackages).toHaveBeenCalledWith(
      {
        dev: false,
        packageManager: 'pnpm',
        packages: [`@sanity/vision@${version}`, `sanity@${version}`],
      },
      {output, workDir},
    )
    expect(output.log).toHaveBeenCalledWith(expect.stringContaining(`prerelease, ${version}`))
  })

  test('installs ^7 and says why when the prerelease lookup fails', async () => {
    const workDir = project({'package.json': manifest({sanity: '^6.0.0'})})
    vi.mocked(withPrerelease).mockRejectedValueOnce(new Error('registry unreachable'))

    await upgradePackages([], {dry: false, output, pinned: {sanity: '^7'}, workDir})

    expect(output.warn).toHaveBeenCalledWith(expect.stringContaining('registry unreachable'))
    expect(installNewPackages).toHaveBeenCalledWith(
      expect.objectContaining({packages: ['sanity@^7']}),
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

  test('asks the user to update catalog entries', async () => {
    const workDir = project({'package.json': manifest({sanity: 'catalog:'})})

    await upgradePackages([], {dry: false, output, pinned, workDir})

    expect(installNewPackages).not.toHaveBeenCalled()
    expect(output.log).toHaveBeenCalledWith(expect.stringContaining('catalog'))
    expect(output.log).toHaveBeenCalledWith(expect.stringContaining('sanity@^7'))
  })
})

describe('scheduled publishing question', () => {
  test.each([
    [
      'the plugin is installed',
      {'package.json': manifest({'@sanity/scheduled-publishing': '^1'})},
      true,
    ],
    [
      'the config enables it',
      {'sanity.config.ts': `export default {scheduledPublishing: {enabled: true}}`},
      true,
    ],
    [
      'the config configures it without `enabled`',
      {'sanity.config.ts': `export default {scheduledPublishing: {inputDateTimeFormat: 'p'}}`},
      true,
    ],
    [
      'the config disables it',
      {'sanity.config.ts': `export default {scheduledPublishing: {enabled: false}}`},
      false,
    ],
    ['the config does not mention it', {'sanity.config.ts': `export default {}`}, false],
    [
      'an earlier run added the plugin',
      {'sanity.config.ts': `import {scheduledPublishing} from '@sanity/scheduled-publishing'`},
      true,
    ],
  ])('suggests %s → %s', async (_, files, expected) => {
    expect(await usesScheduledPublishing(project({'package.json': '{}', ...files}))).toBe(expected)
  })

  test('asks with the suggestion as the default', async () => {
    vi.mocked(isInteractive).mockReturnValue(true)
    vi.mocked(confirm).mockResolvedValue(false)
    const workDir = project({
      'package.json': '{}',
      'sanity.config.ts': `export default {scheduledPublishing: {enabled: true}}`,
    })

    expect(await askScheduledPublishing({answers: {}, dry: false, output, workDir})).toBe('none')
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({default: true}))
  })

  test.each([
    ['a dry run', true, true],
    ['a non-interactive run', false, false],
  ])('takes the suggestion without asking on %s', async (_, dry, interactive) => {
    vi.mocked(isInteractive).mockReturnValue(interactive)
    const workDir = project({'package.json': manifest({'@sanity/scheduled-publishing': '^1'})})

    expect(await askScheduledPublishing({answers: {}, dry, output, workDir})).toBe('all')
    expect(confirm).not.toHaveBeenCalled()
    expect(output.log).toHaveBeenCalledWith(
      expect.stringContaining('--option scheduled-publishing='),
    )
  })

  test('takes the answer from --option without asking', async () => {
    vi.mocked(isInteractive).mockReturnValue(true)
    const workDir = project({'package.json': '{}'})

    expect(
      await askScheduledPublishing({
        answers: {'scheduled-publishing': 'main, preview'},
        dry: false,
        output,
        workDir,
      }),
    ).toBe('main, preview')
    expect(confirm).not.toHaveBeenCalled()
    await expect(
      askScheduledPublishing({answers: {'scheduled-publishing': ''}, dry: false, output, workDir}),
    ).rejects.toThrow('needs a value')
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
  test('passes the answer and a report path to the transform', async () => {
    vi.mocked(isInteractive).mockReturnValue(true)
    vi.mocked(confirm).mockResolvedValue(true)
    const workDir = project({'package.json': '{}'})

    const prepared = await studioV7.prepare!({answers: {}, dry: false, output, workDir})

    expect(prepared).toEqual({
      options: {reportPath: expect.stringMatching(/report\.jsonl$/), scheduledPublishing: 'all'},
      paths: [workDir],
    })
  })

  test('installs the plugin and the packages moved exports come from', async () => {
    const workDir = project({
      'package.json': manifest({sanity: '^6.0.0'}),
      'report.jsonl': `${JSON.stringify({file: '/a.ts', from: 'sanity', internal: false, line: 1, name: 'A', note: '', to: '@sanity/types', type: 'moved'})}\n`,
    })

    await studioV7.finalize!({
      dry: false,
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
