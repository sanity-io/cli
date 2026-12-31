import {realpathSync, statSync} from 'node:fs'

import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {getVcsExecutable} from '../getVcsExecutable.js'

vi.mock('node:fs', () => ({realpathSync: {native: vi.fn()}, statSync: vi.fn()}))

const originalPlatform = process.platform
const projectDir = 'C:\\projects\\studio'
const gitDir = 'C:\\Program Files\\Git\\bin'
const git = `${gitDir}\\git.exe`

beforeEach(() => {
  Object.defineProperty(process, 'platform', {value: 'win32'})
  vi.stubEnv('PATHEXT', '.COM;.EXE;.CMD')
  vi.mocked(realpathSync.native).mockImplementation((path) => path.toString())
})

afterEach(() => {
  Object.defineProperty(process, 'platform', {value: originalPlatform})
  vi.resetAllMocks()
  vi.unstubAllEnvs()
})

describe('getVcsExecutable', () => {
  test('supports quoted absolute PATH entries and only native executables', () => {
    vi.stubEnv('PATH', ` "${gitDir}" `)
    vi.mocked(statSync).mockImplementation(
      (candidate) => ({isFile: () => candidate === git}) as ReturnType<typeof statSync>,
    )

    expect(getVcsExecutable('git', projectDir)).toBe(git)
    expect(realpathSync.native).toHaveBeenCalledWith(`${gitDir}\\git.com`)
    expect(realpathSync.native).not.toHaveBeenCalledWith(`${gitDir}\\git.cmd`)
  })

  test('ignores relative and drive-relative PATH entries', () => {
    vi.stubEnv('PATH', '.;bin;C:bin;\\bin;')

    expect(getVcsExecutable('git', projectDir)).toBeUndefined()
    expect(realpathSync.native).toHaveBeenCalledExactlyOnceWith(projectDir)
    expect(statSync).not.toHaveBeenCalled()
  })

  test('uses native canonical paths to exclude executables inside a workspace reached through an alias', () => {
    const projectAlias = 'Q:\\studio'
    const absoluteProjectBin = `${projectDir}\\bin`
    const redirectedBin = 'C:\\Tools\\redirected'
    vi.stubEnv('PATH', `${projectAlias};${absoluteProjectBin};${redirectedBin};${gitDir}`)
    vi.stubEnv('PATHEXT', '.EXE')
    vi.mocked(realpathSync.native).mockImplementation((path) => {
      if (path === projectAlias) return projectDir
      if (path === `${redirectedBin}\\git.exe`) return `${absoluteProjectBin}\\git.exe`
      return path.toString()
    })
    vi.mocked(statSync).mockImplementation(
      (candidate) => ({isFile: () => candidate === git}) as ReturnType<typeof statSync>,
    )

    expect(getVcsExecutable('git', projectAlias)).toBe(git)
    expect(statSync).toHaveBeenCalledExactlyOnceWith(git)
  })

  test('skips lookup when the working directory cannot be resolved', () => {
    vi.stubEnv('PATH', gitDir)
    vi.mocked(realpathSync.native).mockImplementationOnce(() => {
      throw new Error('Directory is unavailable')
    })

    expect(getVcsExecutable('git', projectDir)).toBeUndefined()
    expect(statSync).not.toHaveBeenCalled()
  })

  test('uses the command name on non-Windows platforms', () => {
    Object.defineProperty(process, 'platform', {value: 'linux'})

    expect(getVcsExecutable('git', '/project')).toBe('git')
    expect(realpathSync.native).not.toHaveBeenCalled()
  })
})
