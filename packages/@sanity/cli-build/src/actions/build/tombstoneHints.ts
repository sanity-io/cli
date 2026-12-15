import {readFile} from 'node:fs/promises'

const IDENTIFIER = String.raw`[\p{ID_Start}$_][\p{ID_Continue}$\u200C\u200D]*`
const DECLARATION = new RegExp(
  String.raw`(?:\/\*\*((?:(?!\*\/)[\s\S])*)\*\/\s*)?(?:export\s+)?(?:declare\s+)?(?:const|let|var|function|class|type|interface)\s+(${IDENTIFIER})([^\n]*)`,
  'gu',
)
const TOMBSTONE_MESSAGE = /[:=]\s*[\w$.]+<\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1\s*>/
const DEPRECATED = /@deprecated\s+([\s\S]*?)(?=\n\s*@\w|$)/
const MISSING_EXPORT = /^\[MISSING_EXPORT\] "([^"]+)" is not exported by/

function deprecationOf(comment: string): string | undefined {
  const text = comment
    .split('\n')
    .map((line) => line.replace(/^\s*\*\s?/, ''))
    .join('\n')
  const notice = DEPRECATED.exec(text)?.[1]?.replaceAll(/\s+/g, ' ').trim()
  return notice || undefined
}

/**
 * Reads what a type declaration file says about exports that no longer exist at runtime: the message
 * of a branded `Tombstone<'…'>` type, otherwise the `@deprecated` notice. These are the same
 * tombstones that tell TypeScript users where an export went.
 */
export function parseTombstoneHints(dts: string): Map<string, string> {
  const hints = new Map<string, string>()
  for (const [, comment, name, rest] of dts.matchAll(DECLARATION)) {
    const message = TOMBSTONE_MESSAGE.exec(rest!)?.[2]?.replaceAll(/\\(.)/g, '$1')
    const hint = message || (comment ? deprecationOf(comment) : undefined)
    if (hint && !hints.has(name!)) hints.set(name!, hint)
  }
  return hints
}

interface BuildLog {
  code?: unknown
  exporter?: unknown
  message?: unknown
}

/**
 * Adds the tombstone hint of each missing export to a failed build's error. Rolldown names the
 * module that should have exported the name, and the hint is read from that module's type
 * declarations, so a build with auto-updates and one without print the same hint.
 */
export async function addTombstoneHints(error: unknown): Promise<unknown> {
  const logs: unknown = (error as {errors?: unknown} | null)?.errors
  if (!(error instanceof Error) || !Array.isArray(logs)) return error

  const hintsByFile = new Map<string, Promise<Map<string, string>>>()
  for (const {code, exporter, message} of logs as BuildLog[]) {
    if (code !== 'MISSING_EXPORT' || typeof exporter !== 'string' || typeof message !== 'string') {
      continue
    }
    const name = MISSING_EXPORT.exec(message)?.[1]
    const dts = exporter.replace(/\.([cm]?)js$/, '.d.$1ts')
    if (!hintsByFile.has(dts)) {
      hintsByFile.set(
        dts,
        readFile(dts, 'utf8').then(parseTombstoneHints, () => new Map()),
      )
    }
    const hint = name && (await hintsByFile.get(dts))?.get(name)
    if (hint)
      error.message = error.message.replace(message, `${message.trimEnd()}\nHelp: ${hint}\n`)
  }
  return error
}
