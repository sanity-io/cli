import {readdir, readFile, stat} from 'node:fs/promises'
import path from 'node:path'
import {styleText} from 'node:util'

import {exitCodes} from '@sanity/cli-core/ExitCodes'
import {type Output} from '@sanity/cli-core/types'

import {buildDebug} from '../buildDebug.js'
import {type SecretPattern, secretPatterns} from './secretPatterns.js'

type BuildTarget = 'app' | 'studio'

/** What the build does when it finds what looks like a secret. */
type OnDetect = 'fail' | 'warn'

/**
 * Code and markup, which can contain base64 data, so patterns without a
 * distinctive prefix only match inside string literals. Other text files, such
 * as `.env`, `.pem` or files without an extension copied from `static/`, are
 * matched as plain text.
 */
const codeExtensions = new Set([
  '.cjs',
  '.css',
  '.html',
  '.js',
  '.json',
  '.map',
  '.mjs',
  '.svg',
  '.webmanifest',
])

/** How many bytes to check for a NUL byte when telling binary files from text. */
const binarySniffLength = 8000

/** Larger files are skipped, to keep the scan fast. */
const maxScannedFileSize = 50 * 1024 * 1024

/** Documented placeholder values, such as AWS's `AKIAIOSFODNN7EXAMPLE`. */
const placeholderMarker = /EXAMPLE/i

/**
 * Compares secrets regardless of whitespace and escaping, so a multi-line key
 * from an environment variable matches its escaped copy in the bundle.
 */
function normalizeSecret(value: string): string {
  return value.replaceAll(/\\[nrt]|\\|\s/g, '')
}

/** Name segments that suggest a variable holds a secret. */
const secretNameSegments = new Set(['PASSWD', 'PASSWORD', 'SECRET', 'TOKEN'])

interface SecretMatch {
  patternName: string
  value: string
}

function matchAll(text: string, pattern: SecretPattern, inStringLiteral: boolean): SecretMatch[] {
  // Inside a string literal: either the whole literal, or after a separator within it
  // ("Bearer sk…", "?token=sk…", "token: sk…"), followed by the rest of the literal. The
  // separator is one space or tab, or `=` / `:` with optional spaces, right after a
  // non-whitespace character. Base64 never has those before a token, and wrapped or
  // indented base64 (a line starting with "sk…") doesn't count. The literal may span
  // lines, as unminified template literals do, and its closing quote may be escaped, as in
  // a source map's `sourcesContent`.
  const source =
    inStringLiteral && pattern.stringLiteralOnly
      ? `["'\`](?:[^"'\`]*?[^\\s"'\`](?:[ \\t]?[=:][ \\t]?|[ \\t]))?(${pattern.pattern.source})(?=[^"'\`]*?\\\\?["'\`])`
      : `(${pattern.pattern.source})`
  const regex = new RegExp(source, `${pattern.pattern.flags}g`)

  const matches: SecretMatch[] = []
  for (const match of text.matchAll(regex)) {
    const value = match[1]
    if (!placeholderMarker.test(value)) {
      matches.push({patternName: pattern.name, value})
    }
  }
  return matches
}

/**
 * Finds values in `text` that look like secrets.
 *
 * @param inStringLiteral - Set when `text` is code, so that patterns without a
 *   distinctive prefix only match inside string literals.
 * @internal
 */
export function findSecrets(text: string, {inStringLiteral = false} = {}): SecretMatch[] {
  return secretPatterns.flatMap((pattern) => matchAll(text, pattern, inStringLiteral))
}

function hasSecretLikeName(key: string): boolean {
  return (
    key.split('_').some((segment) => secretNameSegments.has(segment)) || key.endsWith('PRIVATE_KEY')
  )
}

/** Joins with commas and a final "and": "a, b and c". */
function formatList(items: string[]): string {
  return items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items.at(-1)}` : items.join('')
}

interface EnvironmentVariableFinding {
  key: string

  /** The kind of secret the value looks like; undefined when only the name suggests one. */
  patternName?: string
}

function allowlistHint(keys: string, onDetect: OnDetect): string {
  const outcome = onDetect === 'fail' ? 'to build anyway' : 'to not see this warning again'
  return `If the deployment is private and this was intentional, add ${keys} to secretScan.allowEnvironmentVariables in sanity.cli.ts ${outcome}.`
}

function formatEnvironmentVariableFindings(
  findings: EnvironmentVariableFinding[],
  target: BuildTarget,
  onDetect: OnDetect,
): string {
  if (findings.length === 1) {
    const [{key: rawKey, patternName}] = findings
    const key = styleText('cyan', rawKey)
    return patternName
      ? `The environment variable ${key} looks like it contains ${patternName}. This will be included in the JavaScript bundle, which is served publicly. Remove it from this variable, and revoke it if the ${target} has previously been deployed with it. ${allowlistHint(key, onDetect)}`
      : `The environment variable ${key} may contain a secret, based on its name. Its value will be included in the JavaScript bundle, which is served publicly. If it holds a secret, remove it from this variable, and revoke it if the ${target} has previously been deployed with it. ${allowlistHint(key, onDetect)}`
  }

  return [
    'These environment variables look like they contain secrets. Their values will be included in the JavaScript bundle, which is served publicly:',
    ...findings.map(
      ({key, patternName}) =>
        `  - ${styleText('cyan', key)}: ${patternName ?? 'may contain a secret, based on its name'}`,
    ),
    `Remove the secrets from these variables, and revoke them if the ${target} has previously been deployed with them. ${allowlistHint('the variables', onDetect)}`,
  ].join('\n')
}

/**
 * Warns about public environment variables whose value looks like a secret,
 * or whose name suggests one. Variables in `allowedKeys` are skipped. A single
 * finding gets its own message; several are listed in one. When `onDetect` is
 * `'fail'`, values that look like secrets stop the build; names alone still warn.
 *
 * @returns The secret values found, both reported ones and those in allowed
 *   variables, so the output scan can skip them instead of warning about the
 *   same secret again.
 * @internal
 */
export function warnAboutSecretEnvironmentVariables(
  output: Output,
  env: Record<string, string>,
  target: BuildTarget,
  {allowedKeys = [], onDetect = 'warn'}: {allowedKeys?: string[]; onDetect?: OnDetect} = {},
): Set<string> {
  const knownValues = new Set<string>()
  const findings: EnvironmentVariableFinding[] = []

  for (const key of Object.keys(env).toSorted()) {
    const value = env[key]
    if (!value) continue

    const matches = findSecrets(value)
    for (const match of matches) knownValues.add(match.value)
    if (allowedKeys.includes(key)) continue

    const [match] = matches
    if (match) {
      findings.push({key, patternName: match.patternName})
    } else if (hasSecretLikeName(key)) {
      findings.push({key})
    }
  }

  const valueFindings = findings.filter((finding) => finding.patternName)
  if (onDetect === 'fail' && valueFindings.length > 0) {
    const nameFindings = findings.filter((finding) => !finding.patternName)
    if (nameFindings.length > 0) {
      output.warn(formatEnvironmentVariableFindings(nameFindings, target, 'warn'))
    }
    output.error(formatEnvironmentVariableFindings(valueFindings, target, 'fail'), {
      exit: exitCodes.RUNTIME_ERROR,
    })
  } else if (findings.length > 0) {
    output.warn(formatEnvironmentVariableFindings(findings, target, 'warn'))
  }

  return knownValues
}

/**
 * Lists the files in `outputDir` that contain what looks like a secret, with
 * the kinds of secret found in each.
 *
 * @internal
 */
export async function scanBuildOutputForSecrets(
  outputDir: string,
  {
    ignoredValues = new Set<string>(),
    maxFileSize = maxScannedFileSize,
  }: {
    /** Secret values to leave out, such as ones already reported. */
    ignoredValues?: Set<string>
    /** Files larger than this many bytes are skipped. */
    maxFileSize?: number
  } = {},
): Promise<Map<string, string[]>> {
  const entries = await readdir(outputDir, {recursive: true, withFileTypes: true})
  const findings = new Map<string, string[]>()
  const ignored = new Set([...ignoredValues].map((value) => normalizeSecret(value)))

  for (const entry of entries) {
    if (!entry.isFile()) continue

    const filePath = path.join(entry.parentPath, entry.name)
    if ((await stat(filePath)).size > maxFileSize) continue

    // Images, fonts and other binary files are skipped.
    const content = await readFile(filePath)
    if (content.subarray(0, binarySniffLength).includes(0)) continue

    const text = content.toString('utf8')
    const inStringLiteral = codeExtensions.has(path.extname(entry.name))
    const names = new Set(
      findSecrets(text, {inStringLiteral})
        .filter((match) => !ignored.has(normalizeSecret(match.value)))
        .map((match) => match.patternName),
    )
    if (names.size > 0) {
      findings.set(path.relative(outputDir, filePath), [...names])
    }
  }

  return findings
}

/**
 * Scans the build output and warns about the files that contain what looks
 * like a secret: a single file gets its own message; several are listed in
 * one. With `onDetect: 'fail'`, findings throw instead, failing the build. A
 * scan that can't read the output is logged for debugging and never fails the
 * build.
 *
 * @internal
 */
export async function warnAboutSecretsInBuildOutput(
  output: Output,
  outputDir: string,
  target: BuildTarget,
  {ignoredValues, onDetect = 'warn'}: {ignoredValues?: Set<string>; onDetect?: OnDetect} = {},
): Promise<void> {
  let findings: Map<string, string[]>
  try {
    findings = await scanBuildOutputForSecrets(outputDir, {ignoredValues})
  } catch (error) {
    buildDebug('Failed to scan build output for secrets', {error})
    return
  }

  if (findings.size === 0) return

  const files = [...findings]
    .toSorted(([a], [b]) => a.localeCompare(b))
    .map(([file, names]) => ({
      names: formatList(names),
      path: styleText('cyan', path.relative(process.cwd(), path.join(outputDir, file))),
      plural: names.length > 1,
    }))

  const failHint =
    onDetect === 'fail'
      ? " If these are false matches, set secretScan.onDetect to 'warn' in sanity.cli.ts to build anyway."
      : ''

  let message: string
  if (files.length === 1) {
    const [{names, path: file, plural}] = files
    const it = plural ? 'them' : 'it'
    message = `The build output file ${file} contains what looks like ${names}. This file is served publicly. Remove ${it} from the source code, and revoke ${it} if the ${target} has previously been deployed with ${it}.${failHint}`
  } else {
    message = [
      'These files contain what looks like secrets, and are served publicly:',
      ...files.map(({names, path: file}) => `  - ${file}: ${names}`),
      `Remove the secrets from the source code, and revoke them if the ${target} has previously been deployed with them.${failHint}`,
    ].join('\n')
  }

  if (onDetect === 'fail') throw new Error(message)
  output.warn(message)
}
