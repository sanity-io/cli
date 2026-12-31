import {realpathSync, statSync} from 'node:fs'
import {win32} from 'node:path'

function isInside(directory: string, path: string): boolean {
  const relative = win32.relative(win32.toNamespacedPath(directory), win32.toNamespacedPath(path))
  return relative !== '..' && !relative.startsWith(`..${win32.sep}`) && !win32.isAbsolute(relative)
}

/** Resolve a VCS executable without allowing the Windows project directory in the search. */
export function getVcsExecutable(command: 'git' | 'hg', cwd: string): string | undefined {
  if (process.platform !== 'win32') return command

  let realCwd: string
  try {
    realCwd = realpathSync.native(cwd)
  } catch {
    return undefined
  }

  const searchPath = process.env.PATH ?? process.env.Path ?? ''
  // Batch files require a shell. Only look for executables we can launch directly.
  const extensions = (process.env.PATHEXT ?? '.COM;.EXE')
    .toLowerCase()
    .split(win32.delimiter)
    .filter((ext) => ext === '.exe' || ext === '.com')

  for (const part of searchPath.split(win32.delimiter)) {
    const directory = part.trim().replace(/^"(.*)"$/, '$1')
    if (!win32.isAbsolute(directory) || win32.parse(directory).root.length === 1) continue
    if (isInside(cwd, directory) || isInside(realCwd, directory)) continue

    for (const extension of extensions) {
      const candidate = win32.join(directory, `${command}${extension}`)
      try {
        const realCandidate = realpathSync.native(candidate)
        if (!isInside(realCwd, realCandidate) && statSync(realCandidate).isFile())
          return realCandidate
      } catch {
        continue
      }
    }
  }

  return undefined
}
