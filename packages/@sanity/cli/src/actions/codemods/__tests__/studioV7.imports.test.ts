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
    {
      from: 'sanity/desk',
      internal: false,
      kind: 'type',
      name: 'DeskToolOptions',
      note: 'Moved to `sanity/structure` as `StructureToolOptions`.',
      to: 'sanity/structure',
      toName: 'StructureToolOptions',
    },
  ],
  packages: {pinned: {}},
  removed: [
    {
      from: 'sanity',
      kind: 'runtime',
      name: 'useSource',
      note: 'Use `useWorkspace`.',
      pr: 17_028,
      replacement: {from: 'sanity', kind: 'runtime', name: 'useWorkspace'},
    },
    {
      from: 'sanity',
      kind: 'type',
      name: 'Source',
      note: 'Use `Workspace`.',
      pr: 17_028,
      replacement: {from: 'sanity', kind: 'type', name: 'Workspace'},
    },
    {
      from: 'sanity',
      kind: 'runtime',
      name: 'SourceProvider',
      note: 'Read the workspace with `useWorkspace`.',
      pr: 17_028,
    },
    {from: 'sanity', kind: 'type', name: 'SourceProviderProps', note: 'No replacement.'},
    {
      from: 'sanity',
      kind: 'type',
      name: 'AuthStoreOptions',
      note: 'Use `AuthConfig`.',
      replacement: {from: 'sanity', kind: 'type', name: 'AuthConfig'},
    },
    {
      from: 'sanity',
      kind: 'type',
      name: 'CreateAuthStoreOptions',
      note: 'Use `AuthConfig`.',
      replacement: {from: 'sanity', kind: 'type', name: 'AuthConfig'},
    },
    {from: 'sanity', kind: 'runtime', name: 'buildLegacyTheme', note: 'Use `buildTheme`.'},
  ],
  removedEntries: ['sanity/desk'],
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

const moves = (findings: Finding[]) =>
  findings.flatMap((finding) =>
    finding.type === 'unsupported'
      ? [{name: finding.name, note: finding.note, reason: finding.reason}]
      : [],
  )

function unsupported(findings: Finding[]) {
  return findings.flatMap((finding) =>
    finding.type === 'unsupported'
      ? [{line: finding.line, name: finding.name, reason: finding.reason}]
      : [],
  )
}

describe('studio-v7 import rewrite', () => {
  test('moves a specifier to an import of its new path after the original', () => {
    expect(run(`import {ChangeIndicator, defineConfig} from 'sanity'\n`).output)
      .toMatchInlineSnapshot(`
        "import {defineConfig} from 'sanity'
        import {ChangeIndicator} from 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver/lazy'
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
      "import {structureTool, StructureBuilder} from 'sanity/structure'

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
      import {ChangeIndicator} from 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver/lazy'

      export {ChangeIndicator as Indicator}
      "
    `)
  })

  test('keeps local aliases', () => {
    expect(run(`import {ChangeIndicator as Indicator} from 'sanity'\n`).output).toContain(
      `import {ChangeIndicator as Indicator} from '${LAZY}'`,
    )
  })

  test('renames every reference to a renamed export', () => {
    const {findings, output} = run(`import {deskTool} from 'sanity/desk'

export const plugins = [deskTool()]
export const element = <deskTool.Pane />
export let tool: typeof deskTool
export const tools = {deskTool}
export {deskTool}
`)

    expect(output).toMatchInlineSnapshot(`
      "import {structureTool} from 'sanity/structure'

      export const plugins = [structureTool()]
      export const element = <structureTool.Pane />
      export let tool: typeof structureTool
      export const tools = {deskTool: structureTool}
      export {structureTool as deskTool}
      "
    `)
    expect(findings).toEqual([
      expect.objectContaining({name: 'deskTool', toName: 'structureTool', type: 'moved'}),
    ])
  })

  test('leaves references that a nested binding shadows', () => {
    expect(
      run(`import {deskTool} from 'sanity/desk'

deskTool()
export function configure(deskTool: () => void) {
  return deskTool()
}
`).output,
    ).toMatchInlineSnapshot(`
      "import {structureTool} from 'sanity/structure'

      structureTool()
      export function configure(deskTool: () => void) {
        return deskTool()
      }
      "
    `)
  })

  test('keeps a local alias of a renamed export', () => {
    expect(run(`import {deskTool as desk} from 'sanity/desk'\n\ndesk()\n`).output)
      .toMatchInlineSnapshot(`
        "import {structureTool as desk} from 'sanity/structure'

        desk()
        "
      `)
  })

  test('imports under the old name when the new name is taken', () => {
    const {findings, output} = run(`import {deskTool} from 'sanity/desk'

const structureTool = () => deskTool()
`)

    expect(output).toMatchInlineSnapshot(`
      "import {structureTool as deskTool} from 'sanity/structure'

      const structureTool = () => deskTool()
      "
    `)
    expect(findings).toEqual([expect.objectContaining({keptName: true, name: 'deskTool'})])
  })

  test('keeps type-only imports type-only', () => {
    expect(run(`import type {SanityDocument} from 'sanity'\n`).output).toContain(
      `import type {SanityDocument} from '@sanity/types'`,
    )
    expect(run(`import {type SanityDocument, defineType} from 'sanity'\n`).output)
      .toMatchInlineSnapshot(`
        "import {defineType} from 'sanity'
        import {type SanityDocument} from '@sanity/types'
        "
      `)
  })

  test('keeps inline type specifiers in the import of their new path', () => {
    expect(
      run(`import {type Source, defineConfig, useSource} from 'sanity'

export function useIt(): Source {
  return useSource()
}
export default defineConfig({})
`).output,
    ).toMatchInlineSnapshot(`
      "import {defineConfig, type Workspace, useWorkspace} from 'sanity'

      export function useIt(): Workspace {
        return useWorkspace()
      }
      export default defineConfig({})
      "
    `)
  })

  test('reuses an inline type import of the replacement', () => {
    expect(
      run(`import {type Source, useSource} from 'sanity'
import {type Workspace} from 'sanity'

export const workspace: Source | Workspace = useSource()
`).output,
    ).toMatchInlineSnapshot(`
      "import {useWorkspace} from 'sanity'
      import {type Workspace} from 'sanity'

      export const workspace: Workspace | Workspace = useWorkspace()
      "
    `)
  })

  // A re-exported type that loses `type` is TS1205 under `isolatedModules`, and a value re-export
  // a bundler keeps, of a name the module doesn't have at runtime
  test.each([
    [
      'a moved type',
      `export {type SanityDocument} from 'sanity'\n`,
      `export {type SanityDocument} from '@sanity/types'\n`,
    ],
    [
      'a moved and renamed type',
      `export {type DeskToolOptions} from 'sanity/desk'\n`,
      `export {type StructureToolOptions as DeskToolOptions} from 'sanity/structure'\n`,
    ],
    [
      'a replaced type',
      `export {type Source} from 'sanity'\n`,
      `export {type Workspace as Source} from 'sanity'\n`,
    ],
    [
      'a runtime export re-exported as a type',
      `export {type ChangeIndicator} from 'sanity'\n`,
      `export {type ChangeIndicator} from '${LAZY}'\n`,
    ],
    [
      'a type and a value moving to the same path',
      `export {type StructureBuilder, deskTool} from 'sanity/desk'\n`,
      `export {type StructureBuilder, structureTool as deskTool} from 'sanity/structure'\n`,
    ],
    [
      'a type-only re-export, without adding inline modifiers',
      `export type {SanityDocument} from 'sanity'\n`,
      `export type {SanityDocument} from '@sanity/types'\n`,
    ],
    [
      'a local re-export of a renamed import',
      `import {type DeskToolOptions} from 'sanity/desk'\n\nexport {type DeskToolOptions}\n`,
      `import {type StructureToolOptions} from 'sanity/structure'\n\nexport {type StructureToolOptions as DeskToolOptions}\n`,
    ],
    [
      'a local re-export of a replaced import',
      `import {type Source} from 'sanity'\n\nexport {type Source}\n`,
      `import {type Workspace} from 'sanity'\n\nexport {type Workspace as Source}\n`,
    ],
    [
      'a string-literal export name',
      `export {deskTool as 'desk-tool'} from 'sanity/desk'\n`,
      `export {structureTool as 'desk-tool'} from 'sanity/structure'\n`,
    ],
  ])('keeps `type` on %s', (_, source, expected) => {
    expect(run(source).output).toBe(expected)
  })

  test('drops imports of removed exports the file does not use', () => {
    const {findings, output} = run(`import {buildLegacyTheme, defineConfig} from 'sanity'

export default defineConfig({})
`)

    expect(output).toMatchInlineSnapshot(`
      "import {defineConfig} from 'sanity'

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
    ['a call', 'SourceProvider', 'export const element = SourceProvider({})'],
    ['JSX', 'SourceProvider', 'export const element = <SourceProvider />'],
    ['a type annotation', 'SourceProviderProps', 'export let props: SourceProviderProps'],
    ['a qualified type', 'SourceProviderProps', 'export let name: SourceProviderProps.Name'],
    ['a shorthand property', 'SourceProvider', 'export const providers = {SourceProvider}'],
    ['a re-export', 'SourceProvider', 'export {SourceProvider}'],
    [
      'a shadowing binding',
      'SourceProvider',
      'export function f(SourceProvider: unknown) { return SourceProvider }',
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
  SourceProvider,
} from 'sanity'

export const provider = SourceProvider
`)

    expect(output).toBeUndefined()
    expect(findings).toEqual([
      {
        file: '/project/src/file.tsx',
        from: 'sanity',
        line: 3,
        name: 'SourceProvider',
        note: 'Read the workspace with `useWorkspace`.',
        pr: 17_028,
        type: 'removed-in-use',
      },
    ])
  })

  test('rewrites re-exports under the names they expose and reports removed ones', () => {
    const {findings, output} =
      run(`export {ChangeIndicator, SourceProvider, useSource} from 'sanity'
export type {SanityDocument as Doc} from 'sanity'
`)

    expect(output).toMatchInlineSnapshot(`
      "export {SourceProvider} from 'sanity'
      export {useWorkspace as useSource} from 'sanity'
      export {ChangeIndicator} from 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver/lazy'
      export type {SanityDocument as Doc} from '@sanity/types'
      "
    `)
    expect(findings.map((finding) => [finding.type, 'name' in finding && finding.name])).toEqual([
      ['moved', 'ChangeIndicator'],
      ['removed-in-use', 'SourceProvider'],
      ['replaced', 'useSource'],
      ['moved', 'SanityDocument'],
    ])
  })

  describe('replacements', () => {
    test('imports the replacement and renames references to it', () => {
      const {findings, output} = run(`import {defineConfig, useSource} from 'sanity'

export function useProjectId() {
  return useSource().projectId
}
`)

      expect(output).toMatchInlineSnapshot(`
        "import {defineConfig, useWorkspace} from 'sanity'

        export function useProjectId() {
          return useWorkspace().projectId
        }
        "
      `)
      expect(findings).toEqual([
        {
          file: '/project/src/file.tsx',
          from: 'sanity',
          line: 1,
          name: 'useSource',
          note: 'Use `useWorkspace`.',
          to: 'sanity',
          toName: 'useWorkspace',
          type: 'replaced',
        },
      ])
    })

    test('keeps an emptied import that takes the replacement back', () => {
      expect(
        run(`// Workspace helpers
import type {Source} from 'sanity'

export type Props = {source: Source}
`).output,
      ).toMatchInlineSnapshot(`
        "// Workspace helpers
        import type {Workspace} from 'sanity'

        export type Props = {source: Workspace}
        "
      `)
    })

    test('reuses an existing import of the replacement', () => {
      expect(
        run(`import {useSource, useWorkspace} from 'sanity'

export const same = useSource() === useWorkspace()
`).output,
      ).toMatchInlineSnapshot(`
        "import {useWorkspace} from 'sanity'

        export const same = useWorkspace() === useWorkspace()
        "
      `)
    })

    test('gives two old names with one replacement its name', () => {
      const {findings, output} =
        run(`import {type AuthStoreOptions, type CreateAuthStoreOptions} from 'sanity'

export type Options = AuthStoreOptions | CreateAuthStoreOptions
`)

      expect(output).toMatchInlineSnapshot(`
        "import {type AuthConfig} from 'sanity'

        export type Options = AuthConfig | AuthConfig
        "
      `)
      expect(findings.some((finding) => 'keptName' in finding)).toBe(false)
    })

    test('prints a replacement import that recast breaks over lines in the file style', () => {
      expect(
        run(`import {useContext} from 'react'
import {
  type AuthStoreOptions,
  type CreateAuthStoreOptions,
  ChangeIndicator,
  defineArrayMember,
  defineField,
  defineType,
  type Source,
  useSource,
} from 'sanity'

export function useIt(options: AuthStoreOptions | CreateAuthStoreOptions): Source {
  return useContext(useSource(), ChangeIndicator)
}
export const types = [defineArrayMember, defineField, defineType]
`).output,
      ).toMatchInlineSnapshot(`
        "import {useContext} from 'react'
        import {
          defineArrayMember,
          defineField,
          defineType,
          type AuthConfig,
          type Workspace,
          useWorkspace,
        } from 'sanity'
        import {ChangeIndicator} from 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver/lazy'

        export function useIt(options: AuthConfig | AuthConfig): Workspace {
          return useContext(useWorkspace(), ChangeIndicator)
        }
        export const types = [defineArrayMember, defineField, defineType]
        "
      `)
    })

    test('keeps the old name when the replacement name is taken by something else', () => {
      const {findings, output} = run(`import {useSource} from 'sanity'
import {useWorkspace} from './workspace'

export const both = [useSource(), useWorkspace()]
`)

      expect(output).toMatchInlineSnapshot(`
        "import {useWorkspace as useSource} from 'sanity'
        import {useWorkspace} from './workspace'

        export const both = [useSource(), useWorkspace()]
        "
      `)
      expect(findings).toEqual([expect.objectContaining({keptName: true, type: 'replaced'})])
    })
  })

  describe('replacements over a type-only import of their name', () => {
    test.each([
      ['an inline type specifier', `import {type useWorkspace, useSource} from 'sanity'`],
      [
        'an import type declaration',
        `import type {useWorkspace} from 'sanity'
import {useSource} from 'sanity'`,
      ],
    ])('makes %s a value import for a value use', (_, imports) => {
      const {findings, output} = run(`${imports}

export const workspace: ReturnType<typeof useWorkspace> = useSource()
`)

      expect(output).toContain(
        'export const workspace: ReturnType<typeof useWorkspace> = useWorkspace()',
      )
      expect(output).not.toMatch(/type useWorkspace|import type/)
      expect(output?.match(/useWorkspace\b/g)).toHaveLength(3)
      expect(findings).toEqual([
        expect.objectContaining({toName: 'useWorkspace', type: 'replaced'}),
      ])
      expect(findings.some((finding) => 'keptName' in finding)).toBe(false)
    })

    test('leaves the other names of an import type declaration type-only', () => {
      expect(
        run(`import type {SanityClient, useWorkspace} from 'sanity'
import {useSource} from 'sanity'

export const client: SanityClient | undefined = useSource() ? undefined : undefined
`).output,
      ).toMatchInlineSnapshot(`
        "import type {SanityClient} from 'sanity'
        import {useWorkspace} from 'sanity'

        export const client: SanityClient | undefined = useWorkspace() ? undefined : undefined
        "
      `)
    })

    test('reuses a type-only import for a type use', () => {
      expect(
        run(`import type {Source} from 'sanity'
import type {Workspace} from 'sanity'

export type Both = Source | Workspace
`).output,
      ).toMatchInlineSnapshot(`
        "import type {Workspace} from 'sanity'

        export type Both = Workspace | Workspace
        "
      `)
    })
  })

  test('does not count an object key or property of the replacement name as taken', () => {
    const {findings, output} = run(`import {type Source} from 'sanity'

export const labels = {Workspace: 'workspace'}
export const read = (value: {Workspace: Source}) => value.Workspace
`)

    expect(output).toMatchInlineSnapshot(`
      "import {type Workspace} from 'sanity'

      export const labels = {Workspace: 'workspace'}
      export const read = (value: {Workspace: Workspace}) => value.Workspace
      "
    `)
    expect(findings.some((finding) => 'keptName' in finding)).toBe(false)
  })

  describe('namespace imports', () => {
    test('rewrites moved and replaced members, and reports removed ones with their notes', () => {
      const {findings, output} = run(`import * as sanity from 'sanity'

export function Badge() {
  const workspace = sanity.useSource()
  const props: sanity.Source = workspace
  return <sanity.ChangeIndicator path={[]} />
}
export const config = sanity.defineConfig({})
export const theme = sanity.buildLegacyTheme({})
`)

      expect(output).toMatchInlineSnapshot(`
        "import * as sanity from 'sanity'
        import {ChangeIndicator} from 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver/lazy'

        export function Badge() {
          const workspace = sanity.useWorkspace()
          const props: sanity.Workspace = workspace
          return <ChangeIndicator path={[]} />
        }
        export const config = sanity.defineConfig({})
        export const theme = sanity.buildLegacyTheme({})
        "
      `)
      expect(findings.map((finding) => [finding.type, 'name' in finding && finding.name])).toEqual([
        ['replaced', 'useSource'],
        ['replaced', 'Source'],
        ['moved', 'ChangeIndicator'],
        ['removed-in-use', 'buildLegacyTheme'],
      ])
    })

    test('turns a namespace import whose members all moved into named imports', () => {
      expect(
        run(`import * as desk from 'sanity/desk'

export const plugins = [desk.deskTool()]
export type Builder = desk.StructureBuilder
`).output,
      ).toMatchInlineSnapshot(`
        "import type { StructureBuilder } from 'sanity/structure'
        import { structureTool } from 'sanity/structure'

        export const plugins = [structureTool()]
        export type Builder = StructureBuilder
        "
      `)
    })

    test('avoids names the file already uses', () => {
      expect(
        run(`import * as desk from 'sanity/desk'

const structureTool = () => null
export const plugins = [desk.deskTool(), structureTool()]
`).output,
      ).toMatchInlineSnapshot(`
        "import { structureTool as deskStructureTool } from 'sanity/structure'

        const structureTool = () => null
        export const plugins = [deskStructureTool(), structureTool()]
        "
      `)
    })
  })

  describe('uses it cannot rewrite', () => {
    test('reports module references other than imports and exports', () => {
      const {findings} = run(
        `import 'sanity/desk'
import desk = require('sanity/desk')

export type Builder = import('sanity/desk').StructureBuilder
export type Tool = typeof import('sanity/desk').deskTool
declare module 'sanity/desk' {
  interface Extra {
    a: string
  }
}
vi.mock('sanity/desk')
vi.mock('sanity')
export const where = require.resolve('sanity/desk')
export const sanityPath = require.resolve('sanity')
export const d = desk
`,
        '/project/src/refs.ts',
      )

      expect(unsupported(findings)).toEqual([
        {line: 1, name: '*', reason: 'side-effect'},
        {line: 2, name: '*', reason: 'import-equals'},
        {line: 4, name: 'StructureBuilder', reason: 'import-type'},
        {line: 5, name: 'deskTool', reason: 'import-type'},
        {line: 6, name: '*', reason: 'declare-module'},
        // One finding per module and form in a file: line 13 resolves the same path
        {line: 11, name: '*', reason: 'module-path'},
        {line: 12, name: '*', reason: 'module-path'},
      ])
      expect(findings).toContainEqual(
        expect.objectContaining({
          name: 'deskTool',
          note: 'Moved to `sanity/structure` as `structureTool`.',
          reason: 'import-type',
          removedEntry: true,
        }),
      )
    })

    describe('mock factories', () => {
      test.each(['vi', 'jest'])(
        'names the overridden exports that moved, and where, for %s.mock',
        (runner) => {
          const {findings} = run(
            `${runner}.mock('sanity', async (importOriginal) => ({
  ...(await importOriginal()),
  ChangeIndicator: () => null,
  useClient: () => ({}),
}))
`,
            '/project/src/a.test.tsx',
          )

          expect(moves(findings)).toEqual([
            {
              name: 'ChangeIndicator',
              note: `v7 exports it from \`${LAZY}\`, so overriding it in a mock of \`sanity\` no longer reaches it. Move it into \`${runner}.mock('${LAZY}', …)\`, with the same spread of the original module.`,
              reason: 'module-path',
            },
          ])
        },
      )

      test.each([
        [
          'a block body',
          `async () => { const actual = await load(); return {...actual, ChangeIndicator: 1} }`,
        ],
        ['a typed object', `() => ({...actual, ChangeIndicator: 1}) as never`],
        ['a method', `() => ({...actual, ChangeIndicator() {}})`],
        ['a string key', `() => ({...actual, 'ChangeIndicator': 1})`],
      ])('reads the overrides of a factory with %s', (_, factory) => {
        const {findings} = run(`vi.mock('sanity', ${factory})\n`, '/project/src/b.test.ts')

        expect(unsupported(findings)).toEqual([
          {line: 1, name: 'ChangeIndicator', reason: 'module-path'},
        ])
      })

      test('names the new name and leaves out the spread when the factory has none', () => {
        const {findings} = run(
          `vi.mock('sanity/desk', () => ({deskTool: () => null}))\n`,
          '/project/src/c.test.ts',
        )

        expect(findings).toContainEqual(
          expect.objectContaining({
            name: 'deskTool',
            note: "v7 exports it from `sanity/structure` as `structureTool`, so overriding it in a mock of `sanity/desk` no longer reaches it. Move it into `vi.mock('sanity/structure', …)`.",
            removedEntry: true,
          }),
        )
      })

      test('reports a removed export the factory overrides with its own note', () => {
        const {findings} = run(
          `vi.mock('sanity', () => ({buildLegacyTheme: () => ({})}))\n`,
          '/project/src/d.test.ts',
        )

        expect(moves(findings)).toEqual([
          {name: 'buildLegacyTheme', note: 'Use `buildTheme`.', reason: 'module-path'},
        ])
      })

      test.each([
        ['an unchanged export only', `vi.mock('sanity', () => ({useClient: () => ({})}))`],
        ['a factory it cannot read', `vi.mock('sanity', factory)`],
        ['computed keys', `vi.mock('sanity', () => ({[name]: 1}))`],
        ['a function that returns a call', `vi.mock('sanity', () => make())`],
        ['a function with no return', `vi.mock('sanity', () => {})`],
        ['no factory', `vi.mock('sanity')`],
      ])('falls back to the whole module for %s', (_, source) => {
        const {findings} = run(`${source}\n`, '/project/src/e.test.ts')

        expect(moves(findings)).toEqual([{name: '*', note: undefined, reason: 'module-path'}])
      })
    })

    test.each([
      ['before', `import * as sanity from 'sanity'\nimport * as desk from 'sanity/desk'\n`],
      ['after', `import * as desk from 'sanity/desk'\nimport * as sanity from 'sanity'\n`],
    ])('keeps a namespace import the file never reads, %s one it rewrites', (_, imports) => {
      // An import nothing reads may be there for what loading the module does, such as styles
      const {output} = run(`${imports}\nexport const tool = desk.deskTool()\n`, '/project/a.js')

      expect(output).toContain("import * as sanity from 'sanity'")
      expect(output).not.toContain('sanity/desk')
      expect(output).toContain("import { structureTool } from 'sanity/structure'")
    })

    test('reports other uses of a namespace import', () => {
      const {findings, output} = run(`import * as sanity from 'sanity'

sanity.defineConfig({})
register(sanity)
`)

      expect(output).toBeUndefined()
      expect(unsupported(findings)).toEqual([{line: 4, name: '*', reason: 'namespace'}])
    })

    test.each([
      ['export * from', `export * from 'sanity'`, [{name: '*', reason: 'export-all'}]],
      [
        'destructured require()',
        `const {defineConfig, useSource} = require('sanity')`,
        [{name: 'useSource', reason: 'require'}],
      ],
      ['require()', `const sanity = require('sanity')`, [{name: '*', reason: 'require'}]],
      [
        'destructured import()',
        `const {deskTool} = await import('sanity/desk')`,
        [{name: 'deskTool', reason: 'dynamic-import'}],
      ],
      [
        'import()',
        `const sanity = await import('sanity')`,
        [{name: '*', reason: 'dynamic-import'}],
      ],
    ])('reports %s', (_, source, expected) => {
      const {findings, output} = run(`${source}\n`, '/project/src/file.mjs')

      expect(output).toBeUndefined()
      expect(unsupported(findings).map(({name, reason}) => ({name, reason}))).toEqual(expected)
    })

    test('ignores destructured names that did not change', () => {
      expect(run(`const {defineConfig} = require('sanity')\n`)).toEqual({
        findings: [],
        output: undefined,
      })
    })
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
      `import {ChangeIndicator} from "${LAZY}";`,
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
