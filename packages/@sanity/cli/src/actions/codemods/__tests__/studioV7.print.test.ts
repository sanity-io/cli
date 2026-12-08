import jscodeshift, {type Program} from 'jscodeshift'
import {describe, expect, test} from 'vitest'

import {
  printLikeSource,
  restyleNewImports,
  withoutAddedBlankLines,
  withoutAddedSemicolons,
} from '../../../../codemods/studioV7/print.js'

/** Reprints a file after editing its first import's path, the way the transform does. */
function reprint(source: string): string {
  const root = jscodeshift.withParser('ts')(source)
  const [first] = (root.get().node.program as Program).body
  if (first?.type === 'ImportDeclaration') first.source.value = 'sanity/structure'
  return printLikeSource(root, source)
}

describe('printLikeSource', () => {
  test.each([
    ['LF', '\n'],
    ['CRLF', '\r\n'],
  ])("keeps a file's %s line endings, whatever the platform's", (_, eol) => {
    const source = [
      "import {deskTool} from 'sanity/desk'",
      '',
      'export const tool = deskTool({',
      "  title: 'Content',",
      '})',
      '',
    ].join(eol)

    expect(reprint(source)).toBe(source.replace('sanity/desk', 'sanity/structure'))
  })
})

describe('withoutAddedBlankLines', () => {
  test('drops blank lines recast adds between reprinted properties', () => {
    const source = `export default {
  basePath: '/test',
  scheduledPublishing: {enabled: true},
  tasks: {
    enabled: true,
  },
  document: {
    actions: [],
  },
}
`
    const output = `export default {
  basePath: '/test',

  tasks: {
    enabled: true,
  },

  document: {
    actions: [],
  },
}
`

    expect(withoutAddedBlankLines(source, output)).toBe(`export default {
  basePath: '/test',
  tasks: {
    enabled: true,
  },
  document: {
    actions: [],
  },
}
`)
  })

  test('keeps the blank lines the source has, even next to rewritten lines', () => {
    const source = `import {StructureBuilder} from 'sanity/desk'
import {structureTool} from 'sanity/structure'

export const sb: StructureBuilder = structureTool()

export const other = 1
`
    const output = `import { structureTool, StructureBuilder } from 'sanity/structure';

export const sb: StructureBuilder = structureTool()

export const other = 1
`

    expect(withoutAddedBlankLines(source, output)).toBe(output)
  })

  test('keeps blank lines in reindented code', () => {
    const source = `const a = {\n  b: 1,\n\n  c: 2,\n}\n`
    const output = `const a = {\n    b: 1,\n\n    c: 2,\n}\n`

    expect(withoutAddedBlankLines(source, output)).toBe(output)
  })
})

describe('restyleNewImports', () => {
  test('prints added imports in the file style, inside the import block', () => {
    const source = `import {defineConfig} from 'sanity'
import {structureTool} from 'sanity/structure'

export default defineConfig({})
`
    const output = `import {defineConfig} from 'sanity'
import {structureTool} from 'sanity/structure'

import { scheduledPublishing } from '@sanity/scheduled-publishing';
export default defineConfig({})
`

    expect(restyleNewImports(source, output)).toBe(`import {defineConfig} from 'sanity'
import {structureTool} from 'sanity/structure'
import {scheduledPublishing} from '@sanity/scheduled-publishing'

export default defineConfig({})
`)
  })

  test('restyles and moves added imports that span lines', () => {
    const source = `import {a} from 'a'\n\nexport const b = a\n`
    const output = `import {a} from 'a'\n\nimport {\n  type B,\n  c as d,\n} from 'c';\nimport { e } from 'e';\nexport const b = a\n`

    expect(restyleNewImports(source, output)).toBe(
      `import {a} from 'a'\nimport {\n  type B,\n  c as d,\n} from 'c'\nimport {e} from 'e'\n\nexport const b = a\n`,
    )
  })

  test('leaves an added import that starts a group of imports where it is', () => {
    const source = `import {a} from 'a'\n\nimport {b} from './b'\n\nexport const c = a + b\n`
    const output = `import {a} from 'a'\n\nimport { d } from 'd';\nimport {b} from './b'\n\nexport const c = a + b\n`

    expect(restyleNewImports(source, output)).toBe(
      `import {a} from 'a'\n\nimport {d} from 'd'\nimport {b} from './b'\n\nexport const c = a + b\n`,
    )
  })

  test('does not take code for a statement that spans lines', () => {
    const source = `import {a} from 'a'\n\nexport default a({\n  b: 1,\n})\n`
    const output = `import {a} from 'a'\n\nexport default a({\n  b: 1,\n})\nexport {c} from 'c';\n`

    expect(restyleNewImports(source, output)).toBe(
      `import {a} from 'a'\n\nexport default a({\n  b: 1,\n})\nexport {c} from 'c'\n`,
    )
  })

  test('takes the brace style from the code when no import is on one line', () => {
    const source = `import {\n  a,\n  b,\n} from 'a'\n\nexport const c = {a, b}\n`
    const output = `import { a, b } from 'a/b';\n\nexport const c = {a, b}\n`

    expect(restyleNewImports(source, output)).toBe(
      `import {a, b} from 'a/b'\n\nexport const c = {a, b}\n`,
    )
  })

  test('keeps spaces and semicolons in files that use them', () => {
    const source = `import { a } from 'a';\n\nexport const b = a;\n`
    const output = `import { a } from 'a';\nimport { c } from 'c';\n\nexport const b = a;\n`

    expect(restyleNewImports(source, output)).toBe(output)
  })
})

describe('withoutAddedSemicolons', () => {
  test('drops the semicolons recast adds in a file that has none', () => {
    const source = `export function useIt() {\n  return useSource()\n}\n`
    const output = `export function useIt() {\n  return useWorkspace();\n}\n`

    expect(withoutAddedSemicolons(source, output)).toBe(
      `export function useIt() {\n  return useWorkspace()\n}\n`,
    )
  })

  test('leaves files that use semicolons, and lines the source has', () => {
    expect(withoutAddedSemicolons('const a = 1;\n', 'const b = 2;\n')).toBe('const b = 2;\n')
    expect(withoutAddedSemicolons('const a = 1\n;[a].map(f)\n', 'const a = 1\n;\n')).toBe(
      'const a = 1\n;\n',
    )
  })
})
