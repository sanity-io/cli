import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {type Output} from '@sanity/cli-core'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {getPackageManagerChoice} from '../../../util/packageManager/packageManagerChoice.js'
import {studioV7} from '../studioV7.js'
import {overrideNotes} from '../studioV7/overrides.js'
import {upgradePackages} from '../studioV7/packages.js'
import {REPORT_FILE} from '../studioV7/report.js'

vi.mock('../../../util/packageManager/packageManagerChoice.js', () => ({
  getPackageManagerChoice: vi.fn(),
}))
vi.mock('../studioV7/packages.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../studioV7/packages.js')>()),
  upgradePackages: vi.fn(),
}))

type Manager = 'bun' | 'npm' | 'pnpm' | 'yarn'

const versions = {
  kept: {'@sanity/ui': '^4.4.16'},
  pinned: {'@sanity/types': '^7', react: '^19.3.1', sanity: '^7'},
}

let root: string

beforeEach(() => {
  vi.clearAllMocks()
  root = mkdtempSync(path.join(tmpdir(), 'studio-v7-overrides-'))
})

afterEach(() => {
  rmSync(root, {force: true, recursive: true})
})

function write(relative: string, contents: Record<string, unknown> | string) {
  const file = path.join(root, relative)
  mkdirSync(path.dirname(file), {recursive: true})
  writeFileSync(file, typeof contents === 'string' ? contents : JSON.stringify(contents))
}

function usePackageManager(manager: Manager) {
  vi.mocked(getPackageManagerChoice).mockResolvedValue({chosen: manager, mostOptimal: manager})
}

const notesFor = (workDir = root) => overrideNotes(workDir, versions)

describe('overrideNotes', () => {
  test.each<{field: string; file: string; files: Record<string, string>; manager: Manager}>([
    {
      field: 'overrides',
      file: 'pnpm-workspace.yaml',
      files: {
        'package.json': '{}',
        'pnpm-workspace.yaml': "overrides:\n  '@sanity/types': 5.31.2\n",
      },
      manager: 'pnpm',
    },
    {
      field: 'pnpm.overrides',
      file: 'package.json',
      files: {'package.json': '{"pnpm":{"overrides":{"@sanity/types":"5.31.2"}}}'},
      manager: 'pnpm',
    },
    {
      field: 'resolutions',
      file: 'package.json',
      files: {'package.json': '{"resolutions":{"@sanity/types":"5.31.2"}}'},
      manager: 'pnpm',
    },
    {
      field: 'overrides',
      file: 'package.json',
      files: {'package.json': '{"overrides":{"@sanity/types":"5.31.2"}}'},
      manager: 'npm',
    },
    {
      field: 'resolutions',
      file: 'package.json',
      files: {'package.json': '{"resolutions":{"@sanity/types":"5.31.2"}}'},
      manager: 'yarn',
    },
    {
      field: 'overrides',
      file: 'package.json',
      files: {'package.json': '{"overrides":{"@sanity/types":"5.31.2"}}'},
      manager: 'bun',
    },
    {
      field: 'resolutions',
      file: 'package.json',
      files: {'package.json': '{"resolutions":{"@sanity/types":"5.31.2"}}'},
      manager: 'bun',
    },
  ])('names an override in $field of $file for $manager', async ({field, file, files, manager}) => {
    usePackageManager(manager)
    for (const [name, contents] of Object.entries(files)) write(name, contents)

    expect(await notesFor()).toEqual([
      expect.stringContaining(
        `\`${field}\` in ${file} sets \`@sanity/types\` to \`5.31.2\`, but Studio v7 needs \`@sanity/types@^7\`. ${manager} can still install \`5.31.2\`, now or later, such as in a fresh checkout, or fail to install. Remove the override`,
      ),
    ])
  })

  test('suggests changing the override, or removing it', async () => {
    usePackageManager('pnpm')
    write('pnpm-workspace.yaml', 'overrides:\n  sanity: 6.12.0\n')

    expect(await notesFor()).toEqual([
      expect.stringMatching(
        /Remove the override or change it to `\^7`, then run `pnpm install`\.$/,
      ),
    ])
  })

  test('only suggests removing an npm override, which has to match a direct dependency', async () => {
    usePackageManager('npm')
    write('package.json', {dependencies: {sanity: '6.12.0'}, overrides: {sanity: '6.12.0'}})

    expect(await notesFor()).toEqual([
      expect.stringMatching(/Remove the override, then run `npm install` and the codemod again\.$/),
    ])
  })

  test.each<{manager: Manager; manifest: Record<string, unknown>}>([
    {manager: 'npm', manifest: {pnpm: {overrides: {sanity: '6.12.0'}}}},
    {manager: 'npm', manifest: {resolutions: {sanity: '6.12.0'}}},
    {manager: 'yarn', manifest: {overrides: {sanity: '6.12.0'}}},
    {manager: 'pnpm', manifest: {overrides: {sanity: '6.12.0'}}},
  ])('ignores fields $manager does not read: $manifest', async ({manager, manifest}) => {
    usePackageManager(manager)
    write('package.json', manifest)

    expect(await notesFor()).toEqual([])
  })

  test("reads the project's own package manager when the codemod falls back to another", async () => {
    vi.mocked(getPackageManagerChoice).mockResolvedValue({chosen: 'npm', mostOptimal: 'yarn'})
    write('package.json', {resolutions: {sanity: '6.12.0'}})

    expect(await notesFor()).toEqual([expect.stringContaining('then run `yarn install`')])
  })

  test('ignores package.json overrides that pnpm left out of its lockfile', async () => {
    usePackageManager('pnpm')
    write('package.json', {pnpm: {overrides: {'@sanity/types': '5.31.2', sanity: '6.12.0'}}})
    write('pnpm-lock.yaml', "overrides:\n  '@sanity/types': 5.31.2\n")

    expect(await notesFor()).toEqual([expect.stringContaining('`@sanity/types` to `5.31.2`')])
  })

  test.each([
    ['pnpm.overrides', {pnpm: {overrides: {'@sanity/types': '5.31.2'}}}],
    ['resolutions', {resolutions: {'@sanity/types': '5.31.2'}}],
  ])('ignores %s when pnpm-workspace.yaml overrides the same package', async (_, manifest) => {
    usePackageManager('pnpm')
    write('package.json', manifest)
    write('pnpm-workspace.yaml', "overrides:\n  '@sanity/types': ^7\n")
    write('pnpm-lock.yaml', "overrides:\n  '@sanity/types': ^7\n")

    expect(await notesFor()).toEqual([])
  })

  test('follows a reference that pnpm resolved in its lockfile', async () => {
    usePackageManager('pnpm')
    write('package.json', {
      devDependencies: {'types-version': '^5.31.2'},
      pnpm: {overrides: {'@sanity/types': '$types-version', sanity: 'catalog:'}},
    })
    write('pnpm-workspace.yaml', 'catalog:\n  sanity: ^6\n')
    write('pnpm-lock.yaml', "overrides:\n  '@sanity/types': ^5.31.2\n  sanity: ^6\n")

    expect(await notesFor()).toEqual([
      expect.stringMatching(
        /`@sanity\/types` to `\$types-version` \(`\^5\.31\.2`\).* can still install `\^5\.31\.2`/,
      ),
      expect.stringContaining('`sanity` to `catalog:` (`^6`)'),
    ])
  })

  test.each<{manager: Manager; overrides: Record<string, unknown>; reported: boolean}>([
    {manager: 'npm', overrides: {sanity: '^7'}, reported: false},
    {manager: 'npm', overrides: {sanity: '^6 || ^7'}, reported: false},
    {manager: 'npm', overrides: {sanity: '7.0.0-next.1'}, reported: false},
    {manager: 'npm', overrides: {sanity: 'npm:sanity@6.12.0'}, reported: true},
    {manager: 'npm', overrides: {sanity: 'npm:6.12.0'}, reported: true},
    {manager: 'npm', overrides: {sanity: 'npm:other@6.12.0'}, reported: false},
    {manager: 'npm', overrides: {sanity: 'file:../sanity'}, reported: false},
    {manager: 'npm', overrides: {sanity: 'latest'}, reported: false},
    {manager: 'npm', overrides: {react: '19.2.0'}, reported: true},
    {manager: 'npm', overrides: {'@sanity/ui': '^3.0.0'}, reported: true},
    {manager: 'npm', overrides: {lodash: '4.17.21'}, reported: false},
    {manager: 'npm', overrides: {'sanity@^6': '6.12.0'}, reported: false},
    {manager: 'npm', overrides: {'sanity@7': '6.12.0'}, reported: true},
    {manager: 'npm', overrides: {sanity: {'.': '6.12.0'}}, reported: true},
    {manager: 'npm', overrides: {sanity: {'@sanity/types': '5.31.2'}}, reported: true},
    {manager: 'npm', overrides: {'sanity@6': {'@sanity/types': '5.31.2'}}, reported: false},
    {manager: 'npm', overrides: {'some-plugin': {sanity: '6.12.0'}}, reported: false},
  ])('npm overrides $overrides reported: $reported', async ({manager, overrides, reported}) => {
    usePackageManager(manager)
    write('package.json', {overrides})

    expect(await notesFor()).toHaveLength(Number(reported))
  })

  test.each<{manifest: Record<string, unknown>; reported: boolean}>([
    {
      manifest: {dependencies: {react: '^19.2.2'}, overrides: {react: '^19.2.2'}},
      reported: true,
    },
    {
      manifest: {devDependencies: {react: '^19.2.2'}, overrides: {react: {'.': '^19.2.2'}}},
      reported: true,
    },
    {
      manifest: {dependencies: {react: '^19.2.2'}, overrides: {'react@19': '^19.2.2'}},
      reported: true,
    },
    {
      manifest: {dependencies: {sanity: '^6 || ^7'}, overrides: {sanity: '^6 || ^7'}},
      reported: true,
    },
    {manifest: {dependencies: {sanity: '^6'}, overrides: {sanity: '^7'}}, reported: true},
    {manifest: {dependencies: {react: '19.3.1'}, overrides: {react: '19.3.1'}}, reported: false},
    {manifest: {dependencies: {react: '^19.2.2'}, overrides: {react: '$react'}}, reported: false},
    {
      manifest: {dependencies: {react: '^19.2.2'}, overrides: {sanity: {react: '^19.2.2'}}},
      reported: false,
    },
  ])(
    'npm override that stops a direct dependency from being upgraded, $manifest, reported: $reported',
    async ({manifest, reported}) => {
      usePackageManager('npm')
      write('package.json', manifest)

      expect(await notesFor()).toHaveLength(Number(reported))
    },
  )

  test('says why npm fails when the override accepts Studio v7', async () => {
    usePackageManager('npm')
    write('package.json', {dependencies: {react: '^19.2.2'}, overrides: {react: '^19.2.2'}})

    expect(await notesFor()).toEqual([
      '`overrides` in package.json sets `react` to `^19.2.2`, and the project also depends on `react` directly. npm fails to upgrade it to `^19.3.1` while the override is there. Remove the override, then run `npm install` and the codemod again.',
    ])
  })

  test('leaves out an override that accepts Studio v7 where the upgrade can install', async () => {
    const manifest = {dependencies: {react: '^19.2.2'}, overrides: {react: '^19.2.2'}}
    write('package-lock.json', {})
    write('package.json', manifest)
    write('apps/studio/package.json', {dependencies: {react: '^19.2.2'}})

    usePackageManager('npm')
    expect(await notesFor(path.join(root, 'apps/studio'))).toEqual([])
    usePackageManager('bun')
    expect(await notesFor()).toEqual([])
  })

  test.each([
    ['sanity>@sanity/types', true],
    ['sanity@7>@sanity/types', true],
    ['sanity@>=7>@sanity/types', true],
    ['sanity@6>@sanity/types', false],
    ['some-plugin>@sanity/types', false],
    ['@sanity/types@^7.0.0', true],
    ['@sanity/types@<6', false],
  ])('pnpm selector %s reported: %s', async (selector, reported) => {
    usePackageManager('pnpm')
    write('package.json', {})
    write('pnpm-workspace.yaml', `overrides:\n  '${selector}': 5.31.2\n`)

    expect(await notesFor()).toHaveLength(Number(reported))
  })

  test.each([
    ['**/@sanity/types', false, true],
    ['**/@sanity/types', true, false],
    ['sanity/@sanity/types', false, true],
    ['sanity/**/@sanity/types', false, true],
    ['**/sanity/**/@sanity/types', false, true],
    ['some-plugin/@sanity/types', false, false],
    ['@sanity/types@npm:^7.1.0', true, true],
    ['@sanity/types@npm:^5.0.0', true, false],
  ])('yarn resolution %s, berry: %s, reported: %s', async (selector, berry, reported) => {
    usePackageManager('yarn')
    write('package.json', {resolutions: {[selector]: 'npm:5.31.2'}})
    write(berry ? '.yarnrc.yml' : '.yarnrc', '')

    expect(await notesFor()).toHaveLength(Number(reported))
  })

  test('names the selector when it is more than the package name', async () => {
    usePackageManager('npm')
    write('package.json', {overrides: {sanity: {'@sanity/types@7': '5.31.2'}}})

    expect(await notesFor()).toEqual([
      expect.stringContaining('sets `sanity > @sanity/types@7` to `5.31.2`'),
    ])
  })

  test('follows a $ reference to what the root package.json declares', async () => {
    usePackageManager('npm')
    write('package-lock.json', {})
    write('package.json', {
      dependencies: {sanity: '^6', 'types-version': '^5.31.2'},
      overrides: {'@sanity/types': '$types-version', sanity: '$sanity'},
    })
    write('apps/studio/package.json', {})

    expect(await notesFor(path.join(root, 'apps/studio'))).toEqual([
      expect.stringContaining('`overrides` in ../../package.json sets `@sanity/types`'),
      expect.stringContaining('`overrides` in ../../package.json sets `sanity` to `$sanity`'),
    ])
    expect(await notesFor()).toEqual([expect.stringContaining('`@sanity/types` to')])
  })

  test('follows a catalog: override, unless the codemod upgrades that catalog entry', async () => {
    usePackageManager('pnpm')
    write(
      'pnpm-workspace.yaml',
      "catalog:\n  sanity: ^6\n  '@sanity/types': ^6\noverrides:\n  sanity: 'catalog:'\n  '@sanity/types': 'catalog:'\n",
    )
    write('package.json', {dependencies: {sanity: 'catalog:'}})

    expect(await notesFor()).toEqual([
      expect.stringContaining('sets `@sanity/types` to `catalog:` (`^6`)'),
    ])
  })
})

describe('finalize', () => {
  const output = {error: vi.fn(), log: vi.fn(), warn: vi.fn()} as unknown as Output

  function finalize(dry: boolean) {
    return studioV7.finalize!({
      dry,
      interactive: false,
      json: false,
      options: {reportPath: path.join(root, 'missing.jsonl'), scheduledPublishing: 'no'},
      output,
      workDir: root,
    })
  }

  test.each<{files: Record<string, string>; manager: Manager}>([
    {
      files: {
        'package.json': '{"dependencies":{"sanity":"6.12.0"}}',
        'pnpm-workspace.yaml': "overrides:\n  '@sanity/types': 5.31.2\n",
      },
      manager: 'pnpm',
    },
    {
      files: {
        'package.json':
          '{"dependencies":{"sanity":"6.12.0"},"overrides":{"@sanity/types":"5.31.2"}}',
      },
      manager: 'npm',
    },
    {
      files: {
        'package.json':
          '{"dependencies":{"sanity":"6.12.0"},"resolutions":{"@sanity/types":"5.31.2"}}',
      },
      manager: 'yarn',
    },
  ])('reports a $manager override that pins a Sanity package', async ({files, manager}) => {
    usePackageManager(manager)
    for (const [name, contents] of Object.entries(files)) write(name, contents)
    const expected = {
      result: {packages: [expect.stringContaining('sets `@sanity/types` to `5.31.2`')]},
    }

    expect(await finalize(true)).toMatchObject(expected)
    expect(await finalize(false)).toMatchObject(expected)
  })

  test.each([
    {dependencies: {sanity: '6.12.0'}, overrides: {sanity: '6.12.0'}},
    {dependencies: {sanity: '^6 || ^7'}, overrides: {sanity: '^6 || ^7'}},
  ])('reports an override that makes the install fail: $overrides', async (manifest) => {
    usePackageManager('npm')
    write('package.json', manifest)
    vi.mocked(upgradePackages).mockRejectedValueOnce(new Error('Package installation failed'))

    await expect(finalize(false)).rejects.toThrow('Package installation failed')
    expect(JSON.parse(readFileSync(path.join(root, REPORT_FILE), 'utf8')).packages).toEqual([
      expect.stringContaining(`sets \`sanity\` to \`${manifest.overrides.sanity}\``),
    ])
  })
})
