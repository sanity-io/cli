// jscodeshift runs transforms from its own install
/* oxlint-disable n-js/no-unpublished-import */
import {type Collection} from 'jscodeshift'

/** Above this many line pairs to compare, the output is left as recast prints it. */
const MAX_COMPARISONS = 4_000_000

/**
 * Drops the blank lines recast adds when it reprints an object or a list of statements. A blank
 * line stays when a line diff matches it to one in the source; lines are compared trimmed, so a
 * reindented line still matches.
 */
export function withoutAddedBlankLines(source: string, output: string): string {
  const before = source.split('\n')
  const after = output.split('\n')

  let start = 0
  while (start < before.length && start < after.length && before[start] === after[start]) start++
  let endBefore = before.length
  let endAfter = after.length
  while (endBefore > start && endAfter > start && before[endBefore - 1] === after[endAfter - 1]) {
    endBefore--
    endAfter--
  }

  const a = before.slice(start, endBefore).map((line) => line.trim())
  const b = after.slice(start, endAfter).map((line) => line.trim())
  if (a.length * b.length > MAX_COMPARISONS) return output

  // Longest common subsequence, then mark the lines of `b` it matches
  const lengths = Array.from({length: a.length + 1}, () => new Uint32Array(b.length + 1))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let k = b.length - 1; k >= 0; k--) {
      lengths[i]![k] =
        a[i] === b[k]
          ? lengths[i + 1]![k + 1]! + 1
          : Math.max(lengths[i + 1]![k]!, lengths[i]![k + 1]!)
    }
  }
  const matched = new Uint8Array(b.length)
  for (let i = 0, k = 0; i < a.length && k < b.length;) {
    if (a[i] === b[k]) {
      matched[k] = 1
      i++
      k++
    } else if (lengths[i + 1]![k]! >= lengths[i]![k + 1]!) {
      i++
    } else {
      k++
    }
  }

  const middle = after.slice(start, endAfter).filter((line, k) => line.trim() !== '' || matched[k])
  return [...after.slice(0, start), ...middle, ...after.slice(endAfter)].join('\n')
}

const SINGLE_LINE = /^(?:import|export)\b.*\bfrom\s+['"][^'"]+['"];?\s*$/
// `import {` or `export type {` alone on a line, then one specifier per line, then `} from '…'`
const OPENING = /^(?:import|export)(?:\s+type)?(?:\s+[\w$]+\s*,)?\s*\{\s*$/
const SPECIFIER = /^\s+(?:type\s+)?[\w$]+(?:\s+as\s+[\w$]+)?,?\s*$/
const CLOSING = /^\}\s*from\s+['"][^'"]+['"];?\s*$/

interface Statement {
  end: number
  start: number
}

/** The line ranges of the `import … from` and `export … from` statements, multiline ones too. */
function moduleStatements(lines: string[]): Statement[] {
  const statements: Statement[] = []
  for (let start = 0; start < lines.length; start++) {
    const line = lines[start]!
    if (SINGLE_LINE.test(line)) {
      statements.push({end: start, start})
      continue
    }
    if (!OPENING.test(line)) continue
    let end = start + 1
    while (end < lines.length && SPECIFIER.test(lines[end]!)) end++
    if (end < lines.length && CLOSING.test(lines[end]!)) {
      statements.push({end, start})
      start = end
    }
  }
  return statements
}

const normalized = (lines: string[]) => lines.join(' ').replaceAll(/\s+/g, ' ').trim()

/**
 * Prints the imports and re-exports the codemod adds or rewrites the way the file writes its own
 * (braces with or without spaces, with or without semicolons), and moves one that lands between
 * the blank line closing the import block and the code up into the block.
 */
export function restyleNewImports(source: string, output: string): string {
  const sourceLines = source.split('\n')
  const sourceStatements = moduleStatements(sourceLines)
  const existing = new Set(
    sourceStatements.map(({end, start}) => normalized(sourceLines.slice(start, end + 1))),
  )
  let spaced = (source.match(/^(?:import|export)\b[^\n{]*\{ /gm) ?? []).length
  let tight = (source.match(/^(?:import|export)\b[^\n{]*\{[^ \n]/gm) ?? []).length
  if (spaced === 0 && tight === 0) {
    // No one-line imports to go by: braces opened and closed on one line anywhere in the file
    spaced = (source.match(/\{ [^{}\n]*[^{}\s] \}/g) ?? []).length
    tight = (source.match(/\{[^{}\s][^{}\n]*[^{}\s]\}|\{[^{}\s]\}/g) ?? []).length
  }
  const semicolons = sourceStatements.filter(({end}) => sourceLines[end]!.trimEnd().endsWith(';'))
  const keepSemicolons = semicolons.length * 2 >= sourceStatements.length

  const lines = output.split('\n')
  const statements = moduleStatements(lines)
  const added = statements.filter(
    ({end, start}) => !existing.has(normalized(lines.slice(start, end + 1))),
  )
  for (const {end, start} of added) {
    if (tight > spaced && start === end) {
      lines[start] = lines[start]!.replace(/\{ /, '{').replace(/ \}/, '}')
    }
    if (!keepSemicolons) lines[end] = lines[end]!.replace(/;(\s*)$/, '$1')
  }

  // A run of added statements after the blank line closing the import block moves up into the
  // block. One followed by more imports starts a group of its own, and stays. Dropping a doubled
  // blank line shifts the lines below, so this runs from the bottom up.
  for (let index = added.length - 1; index >= 0; index--) {
    const {end} = added[index]!
    let {start} = added[index]!
    while (added[index - 1]?.end === start - 1) start = added[--index]!.start
    const blank = lines[start - 1]
    const after = lines[end + 1]
    const closesBlock = statements.some((statement) => statement.end === start - 2)
    const beforeImport = statements.some((statement) => statement.start === end + 1)
    if (blank === undefined || blank.trim() !== '' || !closesBlock || beforeImport) continue
    lines.splice(start - 1, end - start + 2, ...lines.slice(start, end + 1), blank)
    // The blank line now closes the block; one that already followed the run would double it
    if (after?.trim() === '') lines.splice(end + 1, 1)
  }
  return lines.join('\n')
}

/**
 * Drops the semicolons recast ends the statements it reprints with, in a file that has none. Only
 * lines the source doesn't have change, and a line that is only `;` stays.
 */
export function withoutAddedSemicolons(source: string, output: string): string {
  if (/;[ \t]*$/m.test(source)) return output
  const existing = new Set(source.split('\n').map((line) => line.trim()))
  return output
    .split('\n')
    .map((line) =>
      existing.has(line.trim()) || line.trim() === ';' ? line : line.replace(/;([ \t]*)$/, '$1'),
    )
    .join('\n')
}

/** Prints the file in the source's own style where recast reprints it. */
export function printLikeSource(root: Collection, source: string): string {
  const quote = /\bfrom\s+"/.test(source) && !/\bfrom\s+'/.test(source) ? 'double' : 'single'
  const trailingComma = /,[ \t]*\r?\n[ \t]*[}\])]/.test(source)
  // The file's own line endings: recast's default is the platform's, CRLF on Windows
  const lineTerminator = source.includes('\r\n') ? '\r\n' : '\n'
  return restyleNewImports(
    source,
    withoutAddedSemicolons(
      source,
      withoutAddedBlankLines(source, root.toSource({lineTerminator, quote, trailingComma})),
    ),
  )
}
