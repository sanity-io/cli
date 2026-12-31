import {realpathSync} from 'node:fs'
import {win32} from 'node:path'

import which from 'which'

function isInside(directory: string, path: string): boolean {
  const relative = win32.relative(win32.toNamespacedPath(directory), win32.toNamespacedPath(path))
  return relative !== '..' && !relative.startsWith(`..${win32.sep}`) && !win32.isAbsolute(relative)
}

/** Resolve Git without allowing the Windows project directory in the search. */
export function getGitExecutable(cwd: string): string | undefined {
  if (process.platform !== 'win32') return 'git'

  let realCwd: string
  try {
    realCwd = realpathSync.native(cwd)
  } catch {
    return undefined
  }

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
    if (isInside(cwd, directory) || isInside(realCwd, directory)) continue

    // A fully qualified name keeps which from implicitly searching the current directory.
    const candidates = which.sync(win32.join(directory, 'git'), {all: true, nothrow: true, pathExt})
    for (const candidate of candidates ?? []) {
      try {
        const realCandidate = realpathSync.native(candidate)
        const extension = win32.extname(realCandidate).toLowerCase()
        if (nativeExtensions.includes(extension) && !isInside(realCwd, realCandidate)) {
          return realCandidate
        }
      } catch {
        continue
      }
    }
  }

  return undefined
}
