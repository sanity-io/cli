import {execSync} from 'node:child_process'
import {realpathSync, statSync} from 'node:fs'
import {parse, resolve} from 'node:path'

import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {tryGitInit} from '../git.js'

vi.mock('node:child_process', () => ({execFileSync: vi.fn(), execSync: vi.fn()}))
vi.mock('node:fs', () => ({realpathSync: vi.fn(), rmSync: vi.fn(), statSync: vi.fn()}))

const workspace = resolve('workspace')
const project = resolve(workspace, 'project')

describe('tryGitInit Mercurial detection', () => {
  beforeEach(() => {
    vi.mocked(realpathSync).mockReturnValue(project)
    vi.mocked(execSync).mockImplementation((command) => {
      if (command === 'git rev-parse --is-inside-work-tree') throw new Error('No Git repository')
      return Buffer.from('')
    })
  })

  afterEach(() => vi.resetAllMocks())

  test('skips Git setup inside a Mercurial workspace', () => {
    vi.mocked(statSync).mockImplementation((path) => {
      if (path === resolve(workspace, '.hg'))
        return {isDirectory: () => true} as ReturnType<typeof statSync>
      return undefined
    })

    expect(tryGitInit(project)).toBe(false)
    expect(vi.mocked(execSync).mock.calls.map(([command]) => command)).toEqual([
      'git --version',
      'git rev-parse --is-inside-work-tree',
    ])
  })

  test('initializes Git when no Mercurial workspace exists', () => {
    vi.mocked(statSync).mockReturnValue(undefined)

    expect(tryGitInit(project)).toBe(true)
    expect(execSync).toHaveBeenCalledWith('git init', {cwd: project, stdio: 'ignore'})
  })

  test('still initializes Git when .hg is a regular file', () => {
    vi.mocked(statSync).mockImplementation((path) => {
      if (path === resolve(workspace, '.hg')) {
        return {isDirectory: () => false} as ReturnType<typeof statSync>
      }
      return undefined
    })

    expect(tryGitInit(project)).toBe(true)
    expect(statSync).toHaveBeenLastCalledWith(resolve(parse(project).root, '.hg'), {
      throwIfNoEntry: false,
    })
  })

  test('still initializes Git when the Mercurial workspace cannot be inspected', () => {
    vi.mocked(statSync).mockImplementation(() => {
      throw new Error('Cannot inspect directory')
    })

    expect(tryGitInit(project)).toBe(true)
    expect(execSync).toHaveBeenCalledWith('git init', {cwd: project, stdio: 'ignore'})
  })
})
