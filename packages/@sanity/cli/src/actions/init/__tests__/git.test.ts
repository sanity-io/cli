import {execFileSync} from 'node:child_process'

import {afterEach, describe, expect, test, vi} from 'vitest'

import {getVcsExecutable} from '../../../util/getVcsExecutable.js'
import {tryGitInit} from '../git.js'

vi.mock('node:child_process', () => ({execFileSync: vi.fn()}))
vi.mock('node:fs', () => ({rmSync: vi.fn()}))
vi.mock('../../../util/getVcsExecutable.js', () => ({getVcsExecutable: vi.fn()}))

const projectDir = 'C:\\projects\\studio'
const git = 'C:\\Program Files\\Git\\bin\\git.exe'
const hg = 'C:\\Mercurial\\hg.exe'

afterEach(() => vi.resetAllMocks())

describe('tryGitInit', () => {
  test('uses resolved executables for repository detection and Git setup', () => {
    vi.mocked(getVcsExecutable).mockImplementation((command) => (command === 'git' ? git : hg))
    vi.mocked(execFileSync).mockImplementation((_exe, args) => {
      if (args?.includes('rev-parse') || args?.includes('root')) throw new Error('No repository')
      return Buffer.from('')
    })

    expect(tryGitInit(projectDir, 'initial commit')).toBe(true)
    expect(vi.mocked(execFileSync).mock.calls.map(([exe, args]) => [exe, args])).toEqual([
      [git, ['--version']],
      [git, ['rev-parse', '--is-inside-work-tree']],
      [hg, ['--cwd', '.', 'root']],
      [git, ['init']],
      [git, ['checkout', '-b', 'main']],
      [git, ['add', '-A']],
      [git, ['commit', '-m', 'initial commit']],
    ])
  })

  test('skips initialization when Git cannot be resolved', () => {
    expect(tryGitInit(projectDir)).toBe(false)
    expect(execFileSync).not.toHaveBeenCalled()
  })
})
