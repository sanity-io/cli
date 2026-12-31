import {execFileSync} from 'node:child_process'

import {afterEach, describe, expect, test, vi} from 'vitest'

import {getGitExecutable} from '../../../util/getGitExecutable.js'
import {tryGitInit} from '../git.js'

vi.mock('node:child_process', () => ({execFileSync: vi.fn()}))
vi.mock('node:fs', () => ({realpathSync: vi.fn(), rmSync: vi.fn(), statSync: vi.fn()}))
vi.mock('../../../util/getGitExecutable.js', () => ({getGitExecutable: vi.fn()}))

const projectDir = 'C:\\projects\\studio'
const git = 'C:\\Program Files\\Git\\bin\\git.exe'

afterEach(() => vi.resetAllMocks())

describe('tryGitInit', () => {
  test('uses the resolved Git executable for repository detection and setup', () => {
    vi.mocked(getGitExecutable).mockReturnValue(git)
    vi.mocked(execFileSync).mockImplementation((_exe, args) => {
      if (args?.includes('rev-parse')) throw new Error('No repository')
      return Buffer.from('')
    })

    expect(tryGitInit(projectDir, 'initial commit')).toBe(true)
    expect(vi.mocked(execFileSync).mock.calls.map(([exe, args]) => [exe, args])).toEqual([
      [git, ['--version']],
      [git, ['rev-parse', '--is-inside-work-tree']],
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
