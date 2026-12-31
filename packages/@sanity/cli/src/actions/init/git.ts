import {execFileSync, type ExecFileSyncOptions} from 'node:child_process'
import {rmSync} from 'node:fs'
import path from 'node:path'

import {getVcsExecutable} from '../../util/getVcsExecutable.js'

const defaultCommitMessage = 'feat: bootstrap sanity studio'

export function tryGitInit(rootDir: string, commitMessage?: string): boolean {
  const execOptions: ExecFileSyncOptions = {cwd: rootDir, stdio: 'ignore'}

  let didInit = false
  try {
    const git = getVcsExecutable('git', rootDir)
    if (!git) return false
    execFileSync(git, ['--version'], execOptions)
    if (isInGitRepository(rootDir, git) || isInMercurialRepository(rootDir)) {
      return false
    }

    execFileSync(git, ['init'], execOptions)
    didInit = true

    execFileSync(git, ['checkout', '-b', 'main'], execOptions)

    execFileSync(git, ['add', '-A'], execOptions)
    execFileSync(git, ['commit', '-m', commitMessage || defaultCommitMessage], execOptions)
    return true
  } catch {
    if (didInit) {
      try {
        rmSync(path.join(rootDir, '.git'), {force: true, recursive: true})
      } catch {
        // intentional noop
      }
    }
    return false
  }
}

function isInGitRepository(rootDir: string, git: string): boolean {
  try {
    execFileSync(git, ['rev-parse', '--is-inside-work-tree'], {cwd: rootDir, stdio: 'ignore'})
    return true
  } catch {
    // intentional noop
  }
  return false
}

function isInMercurialRepository(rootDir: string): boolean {
  try {
    const hg = getVcsExecutable('hg', rootDir)
    if (!hg) return false
    execFileSync(hg, ['--cwd', '.', 'root'], {cwd: rootDir, stdio: 'ignore'})
    return true
  } catch {
    // intentional noop
  }
  return false
}
