import {mkdtempSync, readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'

import jscodeshift from 'jscodeshift'
import {describe, expect, test} from 'vitest'

import {migrate} from '../../../../codemods/studioV7.js'
import {indexExports} from '../../../../codemods/studioV7/imports.js'
import {type Finding, type StudioV7Data} from '../../../../codemods/studioV7/types.js'

const LAZY = 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver/lazy'

const data: StudioV7Data = {
  moved: [
    {
      from: 'sanity',
      internal: true,
      kind: 'runtime',
      name: 'ChangeIndicator',
      note: `Moved to \`${LAZY}\`.`,
      to: LAZY,
    },
    {
      from: 'sanity/desk',
      internal: false,
      kind: 'type',
      name: 'StructureBuilder',
      note: 'Moved to `sanity/structure`.',
      to: 'sanity/structure',
    },
    {
      from: 'sanity/desk',
      internal: false,
      kind: 'runtime',
      name: 'deskTool',
      note: 'Moved to `sanity/structure` as `structureTool`.',
      to: 'sanity/structure',
      toName: 'structureTool',
    },
    {
      from: 'sanity',
      internal: false,
      kind: 'type',
      name: 'SanityDocument',
      note: 'Moved to `@sanity/types`.',
      to: '@sanity/types',
    },
  ],
  removed: [
    {from: 'sanity', kind: 'runtime', name: 'useSource', note: 'Use `useWorkspace`.', pr: 17_028},
    {from: 'sanity', kind: 'type', name: 'Source', note: 'Use `Workspace`.', pr: 17_028},
    {from: 'sanity', kind: 'runtime', name: 'buildLegacyTheme', note: 'Use `buildTheme`.'},
  ],
  source: {generatedAt: '', manifestCommit: '', range: ''},
}
const index = indexExports(data)

function run(source: string, file = '/project/src/file.tsx') {
  const reportPath = path.join(mkdtempSync(path.join(tmpdir(), 'studio-v7-')), 'report.jsonl')
  const api = {j: jscodeshift, jscodeshift, report: () => {}, stats: () => {}}
  const output = migrate({path: file, source}, api, {reportPath}, index)
  let findings: Finding[] = []
  try {
    findings = readFileSync(reportPath, 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line))
  } catch {
    // No findings, no report
  }

  return {findings, output}
}

describe('studio-v7 import rewrite', () => {
  test('moves a specifier to an import of its new path after the original', () => {
    expect(run(`import {ChangeIndicator, defineConfig} from 'sanity'\n`).output)
      .toMatchInlineSnapshot(`
        "import { defineConfig } from 'sanity';
        import { ChangeIndicator } from 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver/lazy';
        "
      `)
  })

  test('merges into an existing import of the new path', () => {
    expect(
      run(`import {StructureBuilder} from 'sanity/desk'
import {structureTool} from 'sanity/structure'

export const sb: StructureBuilder = structureTool()
`).output,
    ).toMatchInlineSnapshot(`
      "import { structureTool, StructureBuilder } from 'sanity/structure';

      export const sb: StructureBuilder = structureTool()
      "
    `)
  })

  test('keeps a file header comment when the first import is emptied', () => {
    expect(
      run(`// The studio's change indicators
import {ChangeIndicator} from 'sanity'

export {ChangeIndicator as Indicator}
`).output,
    ).toMatchInlineSnapshot(`
      "// The studio's change indicators
      import { ChangeIndicator } from 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver/lazy';

      export {ChangeIndicator as Indicator}
      "
    `)
  })

  test('keeps local aliases', () => {
    expect(run(`import {ChangeIndicator as Indicator} from 'sanity'\n`).output).toContain(
      `import { ChangeIndicator as Indicator } from '${LAZY}'`,
    )
  })

  test('imports a renamed export under its old local name', () => {
    expect(run(`import {deskTool} from 'sanity/desk'\n\ndeskTool()\n`).output)
      .toMatchInlineSnapshot(`
        "import { structureTool as deskTool } from 'sanity/structure';

        deskTool()
        "
      `)
  })

  test('keeps type-only imports type-only', () => {
    expect(run(`import type {SanityDocument} from 'sanity'\n`).output).toContain(
      `import type { SanityDocument } from '@sanity/types'`,
    )
    expect(run(`import {type SanityDocument, defineType} from 'sanity'\n`).output)
      .toMatchInlineSnapshot(`
        "import { defineType } from 'sanity';
        import type { SanityDocument } from '@sanity/types';
        "
      `)
  })

  test('drops imports of removed exports the file does not use', () => {
    const {findings, output} = run(`import {buildLegacyTheme, defineConfig} from 'sanity'

export default defineConfig({})
`)

    expect(output).toMatchInlineSnapshot(`
      "import { defineConfig } from 'sanity';

      export default defineConfig({})
      "
    `)
    expect(findings).toEqual([
      {
        file: '/project/src/file.tsx',
        from: 'sanity',
        line: 1,
        name: 'buildLegacyTheme',
        type: 'removed-unused',
      },
    ])
  })

  test.each([
    ['a call', 'useSource', 'export const workspace = useSource()'],
    ['JSX', 'useSource', 'export const element = <useSource.Provider />'],
    ['a type annotation', 'Source', 'export let source: Source'],
    ['a qualified type', 'Source', 'export let name: Source.Name'],
    ['a shorthand property', 'useSource', 'export const hooks = {useSource}'],
    ['a re-export', 'useSource', 'export {useSource}'],
    [
      'a shadowing binding',
      'useSource',
      'export function f(useSource: unknown) { return useSource }',
    ],
  ])('keeps and reports a removed export used in %s', (_, name, usage) => {
    const {findings, output} = run(`import {${name}} from 'sanity'\n\n${usage}\n`)

    expect(output).toBeUndefined()
    expect(findings).toEqual([expect.objectContaining({name, type: 'removed-in-use'})])
  })

  test.each([
    ['a member property', 'config.useSource()'],
    ['an object key', 'export const hooks = {useSource: () => null}'],
    ['a JSX attribute', 'export const element = <Pane useSource />'],
    ['a class member', 'export class Pane { useSource() {} }'],
    ['an interface key', 'export interface Hooks { useSource: () => void }'],
  ])('drops a removed export whose name only appears as %s', (_, usage) => {
    const {findings, output} = run(`import {useSource} from 'sanity'\n\n${usage}\n`)

    expect(output).not.toContain(`from 'sanity'`)
    expect(findings).toEqual([expect.objectContaining({name: 'useSource', type: 'removed-unused'})])
  })

  test('reports removed exports in use with their note, pull request and line', () => {
    const {findings, output} = run(`import {defineConfig} from 'sanity'
import {
  useSource,
} from 'sanity'

export const workspace = useSource()
`)

    expect(output).toBeUndefined()
    expect(findings).toEqual([
      {
        file: '/project/src/file.tsx',
        from: 'sanity',
        line: 3,
        name: 'useSource',
        note: 'Use `useWorkspace`.',
        pr: 17_028,
        type: 'removed-in-use',
      },
    ])
  })

  test('rewrites re-exports and reports removed ones', () => {
    const {findings, output} = run(`export {ChangeIndicator, useSource} from 'sanity'
export type {SanityDocument as Doc} from 'sanity'
`)

    expect(output).toMatchInlineSnapshot(`
      "export { useSource } from 'sanity';
      export { ChangeIndicator } from 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver/lazy';
      export type { SanityDocument as Doc } from '@sanity/types';
      "
    `)
    expect(findings.map((finding) => [finding.type, finding.name])).toEqual([
      ['moved', 'ChangeIndicator'],
      ['removed-in-use', 'useSource'],
      ['moved', 'SanityDocument'],
    ])
  })

  test('records moves into internals entries for the report', () => {
    expect(run(`import {ChangeIndicator} from 'sanity'\n`).findings).toEqual([
      {
        file: '/project/src/file.tsx',
        from: 'sanity',
        internal: true,
        line: 1,
        name: 'ChangeIndicator',
        note: `Moved to \`${LAZY}\`.`,
        to: LAZY,
        type: 'moved',
      },
    ])
  })

  test('keeps double quotes in files that use them', () => {
    expect(run(`import {ChangeIndicator, defineConfig} from "sanity";\n`).output).toContain(
      `import { ChangeIndicator } from "${LAZY}";`,
    )
  })

  test('parses type assertions in .ts files', () => {
    expect(
      run(
        `import {ChangeIndicator} from 'sanity'\n\nexport const c = <unknown>ChangeIndicator\n`,
        '/project/a.ts',
      ).output,
    ).toContain(`from '${LAZY}'`)
  })

  test.each([
    ['an unrelated module', `import {useSource} from './hooks'\n`],
    ['a name the data does not list', `import {defineConfig} from 'sanity'\n`],
    ['a namespace import', `import * as sanity from 'sanity'\n`],
    ['a side-effect import', `import 'sanity'\n`],
  ])('leaves %s alone', (_, source) => {
    expect(run(source)).toEqual({findings: [], output: undefined})
  })
})
