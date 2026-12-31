import {execFileSync} from 'node:child_process'
import {realpathSync, statSync} from 'node:fs'

import {afterEach, describe, expect, test, vi} from 'vitest'

import {tryGitInit} from '../git.js'

vi.mock('node:child_process', () => ({execFileSync: vi.fn()}))
vi.mock('node:fs', () => ({realpathSync: vi.fn(), rmSync: vi.fn(), statSync: vi.fn()}))

const originalPlatform = process.platform
const projectDir = 'C:\\projects\\studio'
const git = 'C:\\Program Files\\Git\\bin\\git.exe'
const hg = 'C:\\Mercurial\\hg.exe'

afterEach(() => {
  Object.defineProperty(process, 'platform', {value: originalPlatform})
  vi.resetAllMocks()
  vi.unstubAllEnvs()
})

describe('tryGitInit on Windows', () => {
  test('uses absolute executables from PATH for Git and Mercurial', () => {
    Object.defineProperty(process, 'platform', {value: 'win32'})
    vi.stubEnv('PATH', ' "C:\\Program Files\\Git\\bin" ;C:\\Mercurial')
    vi.stubEnv('PATHEXT', '.COM;.EXE;.CMD')
    vi.mocked(realpathSync).mockImplementation((path) => path.toString())
    vi.mocked(statSync).mockImplementation((candidate) => {
      if (candidate === git || candidate === hg)
        return {isFile: () => true} as ReturnType<typeof statSync>
      throw new Error('File not found')
    })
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

  test('skips initialization when PATH contains only relative directories', () => {
    Object.defineProperty(process, 'platform', {value: 'win32'})
    vi.stubEnv('PATH', '.;bin;C:bin;\\bin;')
    vi.mocked(realpathSync).mockReturnValue(projectDir)

    expect(tryGitInit(projectDir)).toBe(false)
    expect(statSync).not.toHaveBeenCalled()
    expect(execFileSync).not.toHaveBeenCalled()
  })

  test('skips PATH directories within the project and executables resolved there', () => {
    Object.defineProperty(process, 'platform', {value: 'win32'})
    const absoluteProjectBin = `${projectDir}\\bin`
    const redirectedBin = 'C:\\Tools\\redirected'
    vi.stubEnv(
      'PATH',
      `${projectDir};${absoluteProjectBin};${redirectedBin};C:\\Program Files\\Git\\bin`,
    )
    vi.stubEnv('PATHEXT', '.EXE')
    vi.mocked(realpathSync).mockImplementation((path) => {
      if (path === `${redirectedBin}\\git.exe`) return `${absoluteProjectBin}\\git.exe`
      return path.toString()
    })
    vi.mocked(statSync).mockImplementation(
      (candidate) => ({isFile: () => candidate === git}) as ReturnType<typeof statSync>,
    )

    expect(tryGitInit(projectDir)).toBe(false)
    expect(statSync).toHaveBeenCalledExactlyOnceWith(git)
    expect(execFileSync).toHaveBeenCalledWith(git, ['--version'], {
      cwd: projectDir,
      stdio: 'ignore',
    })
    expect(execFileSync).toHaveBeenCalledTimes(2)
  })
})
