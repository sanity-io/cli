import {mkdtempSync, readFileSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {type Output} from '@sanity/cli-core'
import {beforeEach, describe, expect, test, vi} from 'vitest'

import {type Finding} from '../../../../codemods/studioV7/types.js'
import {PackageManagerCommandError} from '../../../util/packageManager/installPackages.js'
import {studioV7} from '../studioV7.js'
import {projectPath} from '../studioV7/findings.js'
import {upgradePackages} from '../studioV7/packages.js'
import {GENERAL_STEPS, renderReport, REPORT_FILE, writeReportFile} from '../studioV7/report.js'
import {CodeModFinalizeError} from '../types.js'

vi.mock('../studioV7/packages.js', () => ({upgradePackages: vi.fn()}))

const LAZY = 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver/lazy'
const LAZY_NOTE = `Moved to \`${LAZY}\`. Import it only from code that is loaded lazily.`
const workDir = '/project'
const at = (file: string) => path.join(workDir, file)

const findings: Finding[] = [
  {
    file: at('src/a.tsx'),
    from: 'sanity',
    internal: false,
    line: 1,
    name: 'SanityDocument',
    note: '',
    to: '@sanity/types',
    type: 'moved',
  },
  {
    file: at('src/a.tsx'),
    from: 'sanity/desk',
    internal: false,
    line: 2,
    name: 'deskTool',
    note: '',
    to: 'sanity/structure',
    toName: 'structureTool',
    type: 'moved',
  },
  {
    file: at('src/b.tsx'),
    from: 'sanity/desk',
    internal: false,
    keptName: true,
    line: 1,
    name: 'deskTool',
    note: '',
    to: 'sanity/structure',
    toName: 'structureTool',
    type: 'moved',
  },
  {
    file: at('src/b.tsx'),
    from: 'sanity',
    internal: true,
    line: 3,
    name: 'ChangeIndicator',
    note: LAZY_NOTE,
    to: LAZY,
    type: 'moved',
  },
  {
    file: at('src/c.tsx'),
    from: 'sanity',
    line: 4,
    name: 'useSource',
    note: 'Use `useWorkspace`.',
    to: 'sanity',
    toName: 'useWorkspace',
    type: 'replaced',
  },
  {
    file: at('src/c.tsx'),
    from: 'sanity',
    line: 5,
    name: 'buildLegacyTheme',
    type: 'removed-unused',
  },
  {
    file: at('src/d.tsx'),
    from: 'sanity',
    line: 2,
    name: 'SourceProvider',
    note: 'Read the workspace with `useWorkspace()`.',
    pr: 17_028,
    type: 'removed-in-use',
  },
  {
    file: at('src/e.tsx'),
    from: 'sanity',
    line: 7,
    name: 'SourceProvider',
    note: 'Read the workspace with `useWorkspace()`.',
    pr: 17_028,
    type: 'removed-in-use',
  },
  {
    file: at('src/e.tsx'),
    from: 'sanity',
    line: 8,
    name: 'useEventsStore',
    note: 'Removed in v7.',
    type: 'removed-in-use',
  },
  {
    file: at('src/f.ts'),
    from: 'sanity',
    line: 3,
    name: 'useSource',
    reason: 'namespace',
    type: 'unsupported',
  },
  {
    file: at('src/f.ts'),
    from: 'sanity',
    line: 9,
    name: '*',
    reason: 'dynamic-import',
    type: 'unsupported',
  },
  {
    action: 'applied',
    file: at('sanity.config.ts'),
    line: 6,
    message: 'Removed the option.',
    migration: 'scheduled-publishing',
    pr: 17_102,
    type: 'config',
  },
  {
    action: 'manual',
    file: at('sanity.config.ts'),
    line: 9,
    message: 'Add `scheduledPublishing()` to plugins.',
    migration: 'scheduled-publishing',
    pr: 17_102,
    type: 'config',
  },
]

const output = {
  error: vi.fn(),
  log: vi.fn(),
  logDiagnostic: vi.fn(),
  warn: vi.fn(),
} as unknown as Output
const context = {interactive: false, json: false, output}

beforeEach(() => vi.clearAllMocks())

describe('renderReport', () => {
  test('summarizes the changes and lists what is left, grouped by what to do', () => {
    expect(renderReport(findings, workDir)).toMatchInlineSnapshot(`
      "Studio v7 migration
      Updated 4 files: moved 4 imports (1 renamed), replaced 1 removed export, dropped 1 unused import of removed exports, made 1 config change.

      Removed exports still in use (2). The code won't build until you replace them:
        Read the workspace with \`useWorkspace()\`. (https://github.com/sanity-io/sanity/pull/17028)
          - SourceProvider: src/d.tsx:2, src/e.tsx:7
        Removed in v7.
          - useEventsStore: src/e.tsx:8

      Config changes to make yourself (1):
        sanity.config.ts:9: Add \`scheduledPublishing()\` to plugins. (https://github.com/sanity-io/sanity/pull/17102)

      Uses the codemod couldn't rewrite (2):
        src/f.ts:3: reads \`useSource\` from \`sanity\` through a namespace import (\`import * as …\`).
        src/f.ts:9: uses \`sanity\` through a dynamic \`import()\`. Check what it reads against the list of changed exports.

      Moved to internal entries, which can change in any release (1):
        Moved to \`sanity/_dangerously_use_private_internals_that_do_not_follow_semver/lazy\`. Import it only from code that is loaded lazily.
          - ChangeIndicator: src/b.tsx:3

      Imports that keep their old name (1):
        src/b.tsx:1: imports \`structureTool\` as \`deskTool\`, because the file already uses \`structureTool\`

      The codemod reprints the lines it changes, so run your formatter (for example \`prettier --write .\`).

      Also check, for every studio (the codemod can't detect these):
        Node.js 22.21 or later, locally, in CI and wherever the studio builds (sanity#17291).
        Browsers in Baseline 2026: editors on older browsers need to update (sanity#16518).
        A custom \`_document\` component is ignored: move it into a Vite plugin, or set \`unstable_documentComponent: true\` in \`sanity.cli\` for now (sanity#16114).
        A \`<Studio>\` rendered by your own app suspends while it loads, so wrap it in \`<Suspense>\`; it no longer takes \`unstable_noAuthBoundary\` (sanity#16659, sanity#16787).
        Validation and permission hooks see saved changes only, unless you pass \`{listener: 'document'}\` (sanity#16066, sanity#16102).
        \`CurrentUser.role\` is optional: read \`roles\` instead (sanity#15617).
        i18next 27 and react-i18next 18, if the project depends on them directly; empty translations now fall back to English (sanity#16749).
      The full list is in sanity-v7-migration.json."
    `)
  })

  test('says a dry run changed nothing, and lists what it could not check', () => {
    const text = renderReport(findings, workDir, {
      dry: true,
      notices: ['A workspace was not checked.'],
    })

    expect(text).toContain('Not checked (1):\n  A workspace was not checked.')
    // What the real run would change, and no formatting for files nothing wrote
    expect(text).toContain(
      'Would update 4 files: move 4 imports (1 renamed), replace 1 removed export, drop 1 unused import of removed exports, make 1 config change.',
    )
    expect(text).not.toContain('Updated ')
    expect(text).not.toContain('run your formatter')
    expect(text).toContain(
      'This was a dry run, so nothing changed. Run it without --dry to apply the changes and write the full list to sanity-v7-migration.json.',
    )
    expect(text).not.toContain('The full list is in')
  })

  test('says when nothing needed changing', () => {
    expect(renderReport([], workDir)).toMatchInlineSnapshot(`
      "Studio v7 migration
      No code changes were needed.

      Also check, for every studio (the codemod can't detect these):
        Node.js 22.21 or later, locally, in CI and wherever the studio builds (sanity#17291).
        Browsers in Baseline 2026: editors on older browsers need to update (sanity#16518).
        A custom \`_document\` component is ignored: move it into a Vite plugin, or set \`unstable_documentComponent: true\` in \`sanity.cli\` for now (sanity#16114).
        A \`<Studio>\` rendered by your own app suspends while it loads, so wrap it in \`<Suspense>\`; it no longer takes \`unstable_noAuthBoundary\` (sanity#16659, sanity#16787).
        Validation and permission hooks see saved changes only, unless you pass \`{listener: 'document'}\` (sanity#16066, sanity#16102).
        \`CurrentUser.role\` is optional: read \`roles\` instead (sanity#15617).
        i18next 27 and react-i18next 18, if the project depends on them directly; empty translations now fall back to English (sanity#16749)."
    `)
  })
})

describe('report file', () => {
  test('writes every finding with paths relative to the project', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'studio-v7-report-'))

    const file = await writeReportFile(
      [
        {
          file: path.join(dir, 'src/a.tsx'),
          from: 'sanity',
          line: 5,
          name: 'X',
          type: 'removed-unused',
        },
      ],
      dir,
    )

    expect(file).toBe(path.join(dir, REPORT_FILE))
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({
      findings: [{file: 'src/a.tsx', from: 'sanity', line: 5, name: 'X', type: 'removed-unused'}],
      generalSteps: GENERAL_STEPS,
      summary: {configChanges: 0, files: 1, moved: 0, renamed: 0, replaced: 0, unusedRemoved: 1},
      version: 1,
    })
  })
})

function reportedProject() {
  const dir = mkdtempSync(path.join(tmpdir(), 'studio-v7-finalize-'))
  const reportPath = path.join(dir, 'report.jsonl')
  writeFileSync(
    reportPath,
    `${JSON.stringify({file: path.join(dir, 'a.ts'), from: 'sanity', line: 1, name: 'X', type: 'removed-unused'})}\n`,
  )
  return {dir, options: {reportPath, scheduledPublishing: 'no'}}
}

describe('finalize', () => {
  test('prints the report and writes the report file', async () => {
    const {dir, options} = reportedProject()

    await studioV7.finalize!({...context, dry: false, options, workDir: dir})

    expect(output.log).toHaveBeenCalledWith(expect.stringContaining('Studio v7 migration'))
    expect(JSON.parse(readFileSync(path.join(dir, REPORT_FILE), 'utf8')).findings).toHaveLength(1)
  })

  test('does not write the report file on a dry run', async () => {
    const {dir, options} = reportedProject()

    await studioV7.finalize!({...context, dry: true, options, workDir: dir})

    expect(() => readFileSync(path.join(dir, REPORT_FILE))).toThrow()
  })

  test('writes the package notes and notices to the file, as --json returns them', async () => {
    const {dir, options} = reportedProject()
    vi.mocked(upgradePackages).mockResolvedValue(['Kept `sanity-plugin-x` as it is.'])

    const finalized = await studioV7.finalize!({
      ...context,
      dry: false,
      options: {...options, configError: 'Cannot find module'},
      workDir: dir,
    })

    const file = JSON.parse(readFileSync(path.join(dir, REPORT_FILE), 'utf8'))
    expect(file.packages).toEqual(['Kept `sanity-plugin-x` as it is.'])
    expect(file.notices).toEqual([expect.stringContaining("couldn't load the studio config")])
    // The file and --json say the same, apart from where the file is
    const {reportFile, ...result} = (finalized as {result: Record<string, unknown>}).result
    expect(reportFile).toBe(REPORT_FILE)
    expect(result).toEqual(file)
  })

  test('writes the file for notes alone, with no findings', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'studio-v7-finalize-'))
    vi.mocked(upgradePackages).mockResolvedValue(['Kept `sanity-plugin-x` as it is.'])

    await studioV7.finalize!({
      ...context,
      dry: false,
      options: {reportPath: path.join(dir, 'missing.jsonl'), scheduledPublishing: 'no'},
      workDir: dir,
    })

    expect(JSON.parse(readFileSync(path.join(dir, REPORT_FILE), 'utf8'))).toMatchObject({
      findings: [],
      packages: ['Kept `sanity-plugin-x` as it is.'],
    })
    expect(output.log).toHaveBeenCalledWith(
      expect.stringContaining(`The full list is in ${REPORT_FILE}.`),
    )
  })

  test('keeps the notes in the file when the upgrade fails', async () => {
    const {dir, options} = reportedProject()
    vi.mocked(upgradePackages).mockRejectedValue(new Error('Package installation failed'))

    await expect(
      studioV7.finalize!({
        ...context,
        dry: false,
        options: {...options, configError: 'Cannot find module'},
        workDir: dir,
      }),
    ).rejects.toThrow('Package installation failed')
    expect(JSON.parse(readFileSync(path.join(dir, REPORT_FILE), 'utf8')).notices).toHaveLength(1)
  })

  test("says a major upgrade chosen at the prompt didn't happen when the install failed", async () => {
    const {dir, options} = reportedProject()
    vi.mocked(upgradePackages).mockRejectedValue(new Error('Package installation failed'))
    const untriedUpgrades = JSON.stringify([
      {
        from: '2.0.0',
        name: '@sanity/context',
        to: '3.0.1',
        url: 'https://www.npmjs.com/package/@sanity/context',
      },
    ])

    await expect(
      studioV7.finalize!({
        ...context,
        dry: false,
        options: {...options, untriedUpgrades},
        workDir: dir,
      }),
    ).rejects.toThrow('Package installation failed')

    const {packages} = JSON.parse(readFileSync(path.join(dir, REPORT_FILE), 'utf8'))
    expect(packages).toEqual([
      "Didn't upgrade `@sanity/context` from 2.0.0 to 3.0.1: the install failed. Once it succeeds, test what uses it: it's a major version you chose not to review first (https://www.npmjs.com/package/@sanity/context).",
      expect.stringContaining('Installing the upgraded packages failed'),
    ])
    expect(output.log).not.toHaveBeenCalledWith(
      expect.stringContaining('Upgraded `@sanity/context`'),
    )
  })

  test('prints the report before failing on a failed upgrade', async () => {
    const {dir, options} = reportedProject()
    vi.mocked(upgradePackages).mockRejectedValue(new Error('Package installation failed'))

    await expect(
      studioV7.finalize!({...context, dry: false, options, workDir: dir}),
    ).rejects.toThrow('Package installation failed')
    expect(output.log).toHaveBeenCalledWith(expect.stringContaining('Studio v7 migration'))
  })
})

const failedInstall = () =>
  new PackageManagerCommandError('Package installation failed', 'npm error code E404')

const finalizeFailure = async (options: Record<string, string>, workDir: string, json: boolean) => {
  const failure = await studioV7.finalize!({
    ...context,
    dry: false,
    json,
    options,
    workDir,
  }).catch((error: unknown) => error)
  expect(failure).toBeInstanceOf(CodeModFinalizeError)
  return failure as CodeModFinalizeError
}

describe('finalize when the install fails', () => {
  test('writes the report file with a note on the failure, with no findings or other notes', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'studio-v7-finalize-'))
    vi.mocked(upgradePackages).mockRejectedValue(failedInstall())

    await finalizeFailure(
      {reportPath: path.join(dir, 'missing.jsonl'), scheduledPublishing: 'no'},
      dir,
      true,
    )

    const file = JSON.parse(readFileSync(path.join(dir, REPORT_FILE), 'utf8'))
    expect(file.findings).toEqual([])
    expect(file.packages).toEqual([
      expect.stringContaining('Installing the upgraded packages failed'),
    ])
  })

  test('fails with the report as the result, as a completed run returns it', async () => {
    const {dir, options} = reportedProject()
    vi.mocked(upgradePackages).mockRejectedValue(failedInstall())

    const failure = await finalizeFailure(options, dir, true)

    expect(failure.message).toBe('Package installation failed')
    expect(failure.cause).toBeInstanceOf(PackageManagerCommandError)
    const {reportFile, ...result} = failure.result as Record<string, unknown>
    expect(reportFile).toBe(REPORT_FILE)
    expect(result).toEqual(JSON.parse(readFileSync(path.join(dir, REPORT_FILE), 'utf8')))
  })

  test("prints the package manager's output on stderr with --json", async () => {
    const {dir, options} = reportedProject()
    vi.mocked(upgradePackages).mockRejectedValue(failedInstall())

    await finalizeFailure(options, dir, true)

    expect(output.logDiagnostic).toHaveBeenCalledExactlyOnceWith('npm error code E404')
  })

  test("leaves the package manager's output to the install helper without --json", async () => {
    const {dir, options} = reportedProject()
    vi.mocked(upgradePackages).mockRejectedValue(failedInstall())

    await finalizeFailure(options, dir, false)

    expect(output.logDiagnostic).not.toHaveBeenCalled()
  })

  test('prints nothing extra when the failure is not from the package manager', async () => {
    const {dir, options} = reportedProject()
    vi.mocked(upgradePackages).mockRejectedValue(new Error('Could not read package.json'))

    const failure = await finalizeFailure(options, dir, true)

    expect(failure.message).toBe('Could not read package.json')
    expect(output.logDiagnostic).not.toHaveBeenCalled()
  })

  test('prints nothing extra when the package manager printed nothing', async () => {
    const {dir, options} = reportedProject()
    vi.mocked(upgradePackages).mockRejectedValue(
      new PackageManagerCommandError('Package installation failed', ''),
    )

    await finalizeFailure(options, dir, true)

    expect(output.logDiagnostic).not.toHaveBeenCalled()
  })
})

describe('projectPath', () => {
  test('uses forward slashes on Windows too', () => {
    expect(projectPath(String.raw`C:\studio`, String.raw`C:\studio\src\a.tsx`, path.win32)).toBe(
      'src/a.tsx',
    )
    expect(projectPath('/studio', '/studio/src/a.tsx', path.posix)).toBe('src/a.tsx')
  })
})
