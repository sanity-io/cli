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

const MODULE_STATEMENT = /^(?:import|export)\b.*\bfrom\s+['"][^'"]+['"];?\s*$/

/**
 * Prints the imports and re-exports the codemod adds the way the file writes its own (braces
 * with or without spaces, with or without semicolons), and moves one that lands after the blank
 * line closing the import block up into the block.
 */
export function restyleNewImports(source: string, output: string): string {
  const existing = new Set(source.split('\n').map((line) => line.trim()))
  const spaced = (source.match(/^(?:import|export)\b[^\n{]*\{ /gm) ?? []).length
  const tight = (source.match(/^(?:import|export)\b[^\n{]*\{[^ \n]/gm) ?? []).length
  const statements = source.split('\n').filter((line) => MODULE_STATEMENT.test(line))
  const semicolons = statements.filter((line) => line.trimEnd().endsWith(';')).length
  const keepSemicolons = semicolons * 2 >= statements.length

  const lines = output.split('\n')
  const added = new Set<number>()
  for (const [index, line] of lines.entries()) {
    if (!MODULE_STATEMENT.test(line) || existing.has(line.trim())) continue
    let restyled = line
    if (tight > spaced) restyled = restyled.replace(/\{ /, '{').replace(/ \}/, '}')
    if (!keepSemicolons) restyled = restyled.replace(/;(\s*)$/, '$1')
    lines[index] = restyled
    added.add(index)
  }

  for (const index of [...added].toSorted((a, b) => a - b)) {
    const blank = lines[index - 1]
    const before = lines[index - 2]
    if (blank?.trim() !== '' || before === undefined || !MODULE_STATEMENT.test(before)) continue
    lines.splice(index - 1, 2, lines[index]!, blank)
    // The blank line now sits after the import; one that already followed it would double it
    if (lines[index + 1]?.trim() === '') lines.splice(index + 1, 1)
  }
  return lines.join('\n')
}

/** Prints the file in the source's own style where recast reprints it. */
export function printLikeSource(root: Collection, source: string): string {
  const quote = /\bfrom\s+"/.test(source) && !/\bfrom\s+'/.test(source) ? 'double' : 'single'
  const trailingComma = /,[ \t]*\r?\n[ \t]*[}\])]/.test(source)
  return restyleNewImports(
    source,
    withoutAddedBlankLines(source, root.toSource({quote, trailingComma})),
  )
}
