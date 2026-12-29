import {writeFile} from 'node:fs/promises'
import path from 'node:path'

import {
  type ConfigFinding,
  type Finding,
  type MovedFinding,
  type RemovedInUseFinding,
  type ReplacedFinding,
  type UnsupportedFinding,
} from '../../../../codemods/studioV7/types.js'
import {projectPath} from './findings.js'

export const REPORT_FILE = 'sanity-v7-migration.json'

/**
 * v7 changes no code search can tell apply, for every studio to check. The agent skill that
 * finishes the migration has the details for each (`references/undetected-changes.md`).
 */
export const GENERAL_STEPS = [
  'Node.js 22.21 or later, locally, in CI and wherever the studio builds (sanity#17291).',
  'Browsers in Baseline 2025: editors on older browsers need to update (sanity#17241).',
  'A custom `_document` component is ignored: move it into a Vite plugin, or set `unstable_documentComponent: true` in `sanity.cli` for now (sanity#16114).',
  'A `<Studio>` rendered by your own app suspends while it loads, so wrap it in `<Suspense>`; it no longer takes `unstable_noAuthBoundary` (sanity#16659, sanity#16787).',
  "Validation and permission hooks see saved changes only, unless you pass `{listener: 'document'}` (sanity#16066, sanity#16102).",
  '`CurrentUser.role` is optional: read `roles` instead (sanity#15617).',
  'i18next 27 and react-i18next 18, if the project depends on them directly; empty translations now fall back to English (sanity#16749).',
]

/** Bump when the shape of `REPORT_FILE` changes, so a skill reading it can tell. */
const REPORT_VERSION = 1

const pullRequest = (pr: number) => `https://github.com/sanity-io/sanity/pull/${pr}`

const UNSUPPORTED: Record<UnsupportedFinding['reason'], string> = {
  'declare-module': 'a `declare module` augmentation',
  'dynamic-import': 'a dynamic `import()`',
  'export-all': '`export * from`',
  'import-equals': '`import … = require()`',
  'import-type': 'an `import()` type',
  'module-path': 'its path as a string (such as `vi.mock` or `require.resolve`)',
  namespace: 'a namespace import (`import * as …`)',
  require: '`require()`',
  'side-effect': "a side-effect import (`import '…'`)",
}

interface Summary {
  configChanges: number
  files: number
  moved: number
  renamed: number
  replaced: number
  unusedRemoved: number
}

function summarize(findings: Finding[]): Summary {
  const changed = findings.filter(
    (finding) =>
      finding.type === 'moved' ||
      finding.type === 'removed-unused' ||
      finding.type === 'replaced' ||
      (finding.type === 'config' && finding.action === 'applied'),
  )
  const count = (predicate: (finding: Finding) => boolean) =>
    findings.filter((finding) => predicate(finding)).length

  return {
    configChanges: count((finding) => finding.type === 'config' && finding.action === 'applied'),
    files: new Set(changed.map((finding) => finding.file)).size,
    moved: count((finding) => finding.type === 'moved'),
    renamed: count(
      (finding) => finding.type === 'moved' && Boolean(finding.toName) && !finding.keptName,
    ),
    replaced: count((finding) => finding.type === 'replaced'),
    unusedRemoved: count((finding) => finding.type === 'removed-unused'),
  }
}

/** `name` and where it's used, grouped under each note. */
function byNote<T extends {file: string; line: number; name: string; note: string}>(
  findings: T[],
  workDir: string,
): Map<string, Map<string, string[]>> {
  const groups = new Map<string, Map<string, string[]>>()
  for (const finding of findings) {
    const names = groups.get(finding.note) ?? new Map<string, string[]>()
    const locations = names.get(finding.name) ?? []
    locations.push(`${projectPath(workDir, finding.file)}:${finding.line}`)
    names.set(finding.name, locations)
    groups.set(finding.note, names)
  }
  return groups
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`

function section(title: string, lines: string[]): string[] {
  return lines.length === 0 ? [] : ['', title, ...lines]
}

/** The summary printed after the codemod: what it did, then everything left for the user. */
export function renderReport(
  findings: Finding[],
  workDir: string,
  {
    dry = false,
    notices = [],
    packages = [],
  }: {dry?: boolean; notices?: string[]; packages?: string[]} = {},
): string {
  const where = (finding: {file: string; line: number}) =>
    `${projectPath(workDir, finding.file)}${finding.line ? `:${finding.line}` : ''}`
  const summary = summarize(findings)

  const removedInUse = findings.filter(
    (finding): finding is RemovedInUseFinding => finding.type === 'removed-in-use',
  )
  const removedLines = [...byNote(removedInUse, workDir)].flatMap(([note, names]) => {
    const pr = removedInUse.find((finding) => finding.note === note)?.pr
    return [
      `  ${note}${pr ? ` (${pullRequest(pr)})` : ''}`,
      ...[...names].map(([name, locations]) => `    - ${name}: ${locations.join(', ')}`),
    ]
  })

  const manual = findings.filter(
    (finding): finding is ConfigFinding => finding.type === 'config' && finding.action === 'manual',
  )
  const manualLines = manual.map(
    (finding) => `  ${where(finding)}: ${finding.message} (${pullRequest(finding.pr)})`,
  )

  const internal = findings.filter(
    (finding): finding is MovedFinding => finding.type === 'moved' && finding.internal,
  )
  const internalLines = [...byNote(internal, workDir)].flatMap(([note, names]) => [
    `  ${note}`,
    ...[...names].map(([name, locations]) => `    - ${name}: ${locations.join(', ')}`),
  ])

  const keptNames = findings.filter(
    (finding): finding is MovedFinding | ReplacedFinding =>
      (finding.type === 'moved' || finding.type === 'replaced') && Boolean(finding.keptName),
  )
  const keptNameLines = keptNames.map(
    (finding) =>
      `  ${where(finding)}: imports \`${finding.toName}\` as \`${finding.name}\`, because the file already uses \`${finding.toName}\``,
  )

  const unsupported = findings.filter(
    (finding): finding is UnsupportedFinding => finding.type === 'unsupported',
  )
  const unsupportedLines = unsupported.map((finding) => {
    const gone = finding.removedEntry
      ? ` Studio v7 has no \`${finding.from}\`, so this breaks: point it at the entry each name moved to.`
      : ''
    return finding.name === '*'
      ? `  ${where(finding)}: uses \`${finding.from}\` through ${UNSUPPORTED[finding.reason]}.${gone || ` ${finding.note ?? 'Check what it reads against the list of changed exports.'}`}`
      : `  ${where(finding)}: reads \`${finding.name}\` from \`${finding.from}\` through ${UNSUPPORTED[finding.reason]}.${finding.note ? ` ${finding.note}` : gone}`
  })

  // A dry run changes nothing, so it says what the real run would do
  const [move, replace, drop, make] = dry
    ? ['move', 'replace', 'drop', 'make']
    : ['moved', 'replaced', 'dropped', 'made']
  const changes = [
    summary.moved && `${move} ${plural(summary.moved, 'import')} (${summary.renamed} renamed)`,
    summary.replaced && `${replace} ${plural(summary.replaced, 'removed export')}`,
    summary.unusedRemoved &&
      `${drop} ${plural(summary.unusedRemoved, 'unused import')} of removed exports`,
    summary.configChanges && `${make} ${plural(summary.configChanges, 'config change')}`,
  ].filter(Boolean)

  // Point at the file when it has something left to do: a follow-up, a notice or a package note
  const followUps =
    removedLines.length + manualLines.length + unsupportedLines.length + keptNameLines.length > 0 ||
    notices.length > 0 ||
    packages.length > 0

  return [
    'Studio v7 migration',
    changes.length > 0
      ? `${dry ? 'Would update' : 'Updated'} ${plural(summary.files, 'file')}: ${changes.join(', ')}.`
      : 'No code changes were needed.',
    ...section(
      `Removed exports still in use (${new Set(removedInUse.map((finding) => finding.name)).size}). The code won't build until you replace them:`,
      removedLines,
    ),
    ...section(`Config changes to make yourself (${manual.length}):`, manualLines),
    ...section(`Uses the codemod couldn't rewrite (${unsupported.length}):`, unsupportedLines),
    ...section(
      `Moved to internal entries, which can change in any release (${internal.length}):`,
      internalLines,
    ),
    ...section(`Imports that keep their old name (${keptNames.length}):`, keptNameLines),
    '',
    // Only files a real run wrote need formatting
    changes.length > 0 && !dry
      ? 'The codemod reprints the lines it changes, so run your formatter (for example `prettier --write .`).'
      : '',
    ...section(
      `Not checked (${notices.length}):`,
      notices.map((notice) => `  ${notice}`),
    ),
    ...section(
      `Packages to look at (${packages.length}):`,
      packages.map((note) => `  ${note}`),
    ),
    ...section(
      "Also check, for every studio (the codemod can't detect these):",
      GENERAL_STEPS.map((step) => `  ${step}`),
    ),
    dry
      ? `This was a dry run, so nothing changed. Run it without --dry to apply the changes${followUps ? ` and write the full list to ${REPORT_FILE}` : ''}.`
      : followUps
        ? `The full list is in ${REPORT_FILE}.`
        : '',
  ]
    .filter((line, index, lines) => line !== '' || (index > 0 && lines[index - 1] !== ''))
    .join('\n')
    .trimEnd()
}

/** The report as data, with paths relative to the studio: the report file, and `--json`. */
export function reportDocument(
  findings: Finding[],
  workDir: string,
  {notices = [], packages = []}: ReportNotes = {},
) {
  return {
    findings: findings.map((finding) => ({...finding, file: projectPath(workDir, finding.file)})),
    generalSteps: GENERAL_STEPS,
    ...(notices.length > 0 ? {notices} : {}),
    ...(packages.length > 0 ? {packages} : {}),
    summary: summarize(findings),
    version: REPORT_VERSION,
  }
}

/** What the report says besides the findings: what went unchecked, and packages to look at. */
export interface ReportNotes {
  notices?: string[]
  packages?: string[]
}

/** Whether there's anything for a person or an agent to act on, so a report file is worth writing. */
export function hasReport(
  findings: Finding[],
  {notices = [], packages = []}: ReportNotes,
): boolean {
  return findings.length > 0 || notices.length > 0 || packages.length > 0
}

/**
 * Writes the report, with paths relative to the project, for people and agents to work through:
 * everything `--json` prints as `finalize`, so it's complete when the install fails.
 */
export async function writeReportFile(
  findings: Finding[],
  workDir: string,
  notes: ReportNotes = {},
): Promise<string> {
  const file = path.join(workDir, REPORT_FILE)
  await writeFile(file, `${JSON.stringify(reportDocument(findings, workDir, notes), null, 2)}\n`)
  return file
}
