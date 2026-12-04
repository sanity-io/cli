import {describe, expect, test} from 'vitest'

import {withoutAddedBlankLines} from '../../../../codemods/studioV7/print.js'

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
