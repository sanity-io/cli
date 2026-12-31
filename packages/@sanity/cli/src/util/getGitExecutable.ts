import {realpathSync} from 'node:fs'
import {win32} from 'node:path'

import which from 'which'

function isExcluded(directory: string, path: string, excludeSubdirectories: boolean): boolean {
  const relative = win32.relative(win32.toNamespacedPath(directory), win32.toNamespacedPath(path))
  if (relative === '') return true
  return (
    excludeSubdirectories &&
    relative !== '..' &&
    !relative.startsWith(`..${win32.sep}`) &&
    !win32.isAbsolute(relative)
  )
}

/** Resolve Git without allowing executables directly in the Windows working directory. */
export function getGitExecutable(
  cwd: string,
  {excludeSubdirectories = true}: {excludeSubdirectories?: boolean} = {},
): string | undefined {
  if (process.platform !== 'win32') return 'git'

  let realCwd: string
  try {
    realCwd = realpathSync.native(cwd)
  } catch {
    // A path comparison alone cannot rule out another spelling of this directory.
    return undefined
  }

  const isExcludedDirectory = (directory: string) =>
    isExcluded(cwd, directory, excludeSubdirectories) ||
    isExcluded(realCwd, directory, excludeSubdirectories)

  const searchPath = process.env.PATH ?? process.env.Path ?? ''
  // Batch files require a shell. Only look for executables we can launch directly.
  const nativeExtensions: string[] = (process.env.PATHEXT ?? '.COM;.EXE')
    .toLowerCase()
    .split(win32.delimiter)
    .filter((ext) => ext === '.exe' || ext === '.com')
  if (nativeExtensions.length === 0) return undefined
  const pathExt = nativeExtensions.join(win32.delimiter)

  for (const part of searchPath.split(win32.delimiter)) {
    const directory = part.trim().replace(/^"(.*)"$/, '$1')
    if (!win32.isAbsolute(directory) || win32.parse(directory).root.length === 1) continue
    if (isExcludedDirectory(directory)) continue

    // A fully qualified name keeps which from implicitly searching the current directory.
    const candidates = which.sync(win32.join(directory, 'git'), {all: true, nothrow: true, pathExt})
    for (const candidate of candidates ?? []) {
      try {
        const realCandidate = realpathSync.native(candidate)
        const extension = win32.extname(realCandidate).toLowerCase()
        if (
          nativeExtensions.includes(extension) &&
          !isExcludedDirectory(win32.dirname(realCandidate))
        ) {
          return realCandidate
        }
      } catch {
        continue
      }
    }
  }

  return undefined
}
