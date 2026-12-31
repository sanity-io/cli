import type which from 'which'

import {realpathSync} from 'node:fs'
import {win32} from 'node:path'

import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {getGitExecutable} from '../getGitExecutable.js'

const mockWhich = vi.hoisted(() =>
  vi.fn<(path: string, options: which.Options) => readonly string[] | null>(),
)
vi.mock('which', () => ({default: {sync: mockWhich}}))
vi.mock('node:fs', () => ({realpathSync: {native: vi.fn()}}))
vi.mock('node:os', () => ({homedir: () => 'C:/Users/me'}))

const originalPlatform = process.platform
const projectDir = 'C:/projects/studio'
const gitDir = 'C:/Program Files/Git/bin'
const git = win32.join(gitDir, 'git.exe')

beforeEach(() => {
  Object.defineProperty(process, 'platform', {value: 'win32'})
  vi.stubEnv('PATHEXT', '.COM;.EXE;.CMD')
  vi.mocked(realpathSync.native).mockImplementation((path) => path.toString())
  mockWhich.mockReturnValue(null)
})

afterEach(() => {
  Object.defineProperty(process, 'platform', {value: originalPlatform})
  vi.resetAllMocks()
  vi.unstubAllEnvs()
})

describe('getGitExecutable', () => {
  test('looks up a qualified name and restricts extensions to native executables', () => {
    vi.stubEnv('PATH', ` "${gitDir}" `)
    mockWhich.mockReturnValueOnce([git])

    expect(getGitExecutable(projectDir)).toBe(git)
    expect(mockWhich).toHaveBeenCalledExactlyOnceWith(win32.join(gitDir, 'git'), {
      all: true,
      nothrow: true,
      pathExt: '.com;.exe',
    })
  })

  test('ignores relative and drive-relative PATH entries', () => {
    vi.stubEnv('PATH', '.;bin;C:bin;/bin;')

    expect(getGitExecutable(projectDir)).toBeUndefined()
    expect(mockWhich).not.toHaveBeenCalled()
  })

  test('checks later matches when an earlier result resolves inside the canonical workspace', () => {
    const projectAlias = 'Q:/studio'
    const redirectedDir = 'C:/Tools/redirected'
    const redirectedGit = win32.join(redirectedDir, 'git.com')
    const permittedGit = win32.join(redirectedDir, 'git.exe')
    vi.stubEnv('PATH', `${projectAlias};${projectDir}/bin;${redirectedDir}`)
    vi.mocked(realpathSync.native).mockImplementation((path) => {
      if (path === projectAlias) return projectDir
      if (path === redirectedGit) return win32.join(projectDir, 'bin/git.com')
      return path.toString()
    })
    mockWhich.mockReturnValueOnce([redirectedGit, permittedGit])

    expect(getGitExecutable(projectAlias)).toBe(permittedGit)
    expect(mockWhich).toHaveBeenCalledExactlyOnceWith(win32.join(redirectedDir, 'git'), {
      all: true,
      nothrow: true,
      pathExt: '.com;.exe',
    })
  })

  test.each(['C:/Users/me', 'C:/'])(
    'finds user-installed Git when reading config from %s',
    (cwd) => {
      const userGitDir = 'C:/Users/me/AppData/Local/Programs/Git/cmd'
      const userGit = win32.join(userGitDir, 'git.exe')
      const packageBin = win32.join(cwd, 'project/Node_Modules/.bin')
      vi.stubEnv('PATH', `${cwd};${packageBin};${userGitDir}`)
      mockWhich.mockReturnValueOnce([userGit])

      expect(getGitExecutable(cwd, {forConfig: true})).toBe(userGit)
      expect(mockWhich).toHaveBeenCalledExactlyOnceWith(win32.join(userGitDir, 'git'), {
        all: true,
        nothrow: true,
        pathExt: '.com;.exe',
      })
    },
  )

  test('excludes project subdirectories when reading Git config from a project', () => {
    vi.stubEnv('PATH', `${projectDir}/node_modules/.bin;${projectDir}/tools;${gitDir}`)
    mockWhich.mockReturnValueOnce([git])

    expect(getGitExecutable(projectDir, {forConfig: true})).toBe(git)
    expect(mockWhich).toHaveBeenCalledExactlyOnceWith(win32.join(gitDir, 'git'), {
      all: true,
      nothrow: true,
      pathExt: '.com;.exe',
    })
  })

  test.each([false, true])(
    'ignores package-local PATH entries outside the working directory (forConfig=%s)',
    (forConfig) => {
      vi.stubEnv('PATH', `C:/projects/Node_Modules/.bin;${gitDir}`)
      mockWhich.mockReturnValueOnce([git])

      expect(getGitExecutable(projectDir, {forConfig})).toBe(git)
      expect(mockWhich).toHaveBeenCalledExactlyOnceWith(win32.join(gitDir, 'git'), {
        all: true,
        nothrow: true,
        pathExt: '.com;.exe',
      })
    },
  )

  test.each([false, true])(
    'skips a candidate resolving to a package-local executable outside the workspace (forConfig=%s)',
    (forConfig) => {
      const redirectedGit = win32.join(gitDir, 'git.com')
      vi.stubEnv('PATH', gitDir)
      mockWhich.mockReturnValueOnce([redirectedGit, git])
      vi.mocked(realpathSync.native).mockImplementation((path) =>
        path === redirectedGit
          ? win32.normalize('C:/projects/node_modules/.bin/git.com')
          : path.toString(),
      )

      expect(getGitExecutable(projectDir, {forConfig})).toBe(git)
    },
  )

  test('still skips a config lookup that resolves to Git directly in the working directory', () => {
    const redirectedGit = win32.join(gitDir, 'git.com')
    vi.stubEnv('PATH', gitDir)
    mockWhich.mockReturnValueOnce([redirectedGit, git])
    vi.mocked(realpathSync.native).mockImplementation((path) =>
      path === redirectedGit ? win32.join(projectDir, 'git.com') : path.toString(),
    )

    expect(getGitExecutable(projectDir, {forConfig: true})).toBe(git)
  })

  test('skips a candidate that resolves to a batch wrapper', () => {
    const nextGit = win32.join(gitDir, 'git.com')
    vi.stubEnv('PATH', gitDir)
    mockWhich.mockReturnValueOnce([git, nextGit])
    vi.mocked(realpathSync.native).mockImplementation((path) =>
      path === git ? win32.join(gitDir, 'git.cmd') : path.toString(),
    )

    expect(getGitExecutable(projectDir)).toBe(nextGit)
  })

  test('skips lookup when the working directory cannot be resolved', () => {
    vi.stubEnv('PATH', gitDir)
    vi.mocked(realpathSync.native).mockImplementationOnce(() => {
      throw new Error('Directory is unavailable')
    })

    expect(getGitExecutable(projectDir)).toBeUndefined()
    expect(mockWhich).not.toHaveBeenCalled()
  })

  test('skips an executable whose native path cannot be resolved', () => {
    const unavailableGit = win32.join(gitDir, 'git.com')
    vi.stubEnv('PATH', gitDir)
    mockWhich.mockReturnValueOnce([unavailableGit, git])
    vi.mocked(realpathSync.native).mockImplementation((path) => {
      if (path === unavailableGit) throw new Error('Native path is unavailable')
      return path.toString()
    })

    expect(getGitExecutable(projectDir)).toBe(git)
  })

  test.each(['', '.CMD;.BAT'])(
    'skips lookup without a native extension in PATHEXT (%s)',
    (extensions) => {
      vi.stubEnv('PATH', gitDir)
      vi.stubEnv('PATHEXT', extensions)

      expect(getGitExecutable(projectDir)).toBeUndefined()
      expect(mockWhich).not.toHaveBeenCalled()
    },
  )

  test('uses the command name on non-Windows platforms', () => {
    Object.defineProperty(process, 'platform', {value: 'linux'})

    expect(getGitExecutable('/project')).toBe('git')
    expect(realpathSync.native).not.toHaveBeenCalled()
  })
})
