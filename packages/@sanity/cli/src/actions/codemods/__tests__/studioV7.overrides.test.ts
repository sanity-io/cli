import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {type Output} from '@sanity/cli-core'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {getPackageManagerChoice} from '../../../util/packageManager/packageManagerChoice.js'
import {studioV7} from '../studioV7.js'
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

  test('reports an override that makes the install fail', async () => {
    usePackageManager('npm')
    write('package.json', {dependencies: {sanity: '^6'}, overrides: {sanity: '6.12.0'}})
    vi.mocked(upgradePackages).mockRejectedValueOnce(new Error('Package installation failed'))

    await expect(finalize(false)).rejects.toThrow('Package installation failed')
    expect(JSON.parse(readFileSync(path.join(root, REPORT_FILE), 'utf8')).packages).toEqual([
      expect.stringContaining('sets `sanity` to `6.12.0`'),
    ])
  })
})
