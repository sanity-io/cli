import {describe, expect, test} from 'vitest'

import {collectImports} from '../collectImports.js'

const INTERNALS = 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver'

describe('collectImports', () => {
  test('collects named, renamed and default imports', () => {
    const code = `
      import Default, {useClient, useSchema as useStudioSchema} from 'sanity'
      import {Pane} from "sanity/structure"
    `
    expect(collectImports(code, '/project/plugin.ts')).toEqual([
      {entry: 'sanity', name: 'default'},
      {entry: 'sanity', name: 'useClient'},
      {entry: 'sanity', name: 'useSchema'},
      {entry: 'sanity/structure', name: 'Pane'},
    ])
  })

  test('collects namespace imports as *', () => {
    const code = `import * as internals from '${INTERNALS}/lazy'`
    expect(collectImports(code, '/project/plugin.js')).toEqual([
      {entry: `${INTERNALS}/lazy`, name: '*'},
    ])
  })

  test('collects re-exports', () => {
    const code = `
      export {useDocumentPane, DocumentPane as Pane} from '${INTERNALS}/structure'
      export * from '${INTERNALS}'
      export * as router from '${INTERNALS}/router'
      export {default} from 'sanity/cli'
      const local = 1
      export {local}
    `
    expect(collectImports(code, '/project/index.ts')).toEqual([
      {entry: `${INTERNALS}/structure`, name: 'useDocumentPane'},
      {entry: `${INTERNALS}/structure`, name: 'DocumentPane'},
      {entry: INTERNALS, name: '*'},
      {entry: `${INTERNALS}/router`, name: '*'},
      {entry: 'sanity/cli', name: 'default'},
    ])
  })

  test('collects dynamic imports with a string literal as *', () => {
    const code = `
      const a = import('${INTERNALS}/lazy')
      const b = import(\`sanity/structure\`)
      const name = 'sanity'
      const c = import(name)
      const d = import(\`sanity/\${name}\`)
    `
    expect(collectImports(code, '/project/lazy.js')).toEqual([
      {entry: `${INTERNALS}/lazy`, name: '*'},
      {entry: 'sanity/structure', name: '*'},
    ])
  })

  test('ignores type-only imports and exports', () => {
    const code = `
      import type {SanityClient} from 'sanity'
      import {type Schema, useClient} from 'sanity'
      export type {Pane} from 'sanity/structure'
      export {type Router} from '${INTERNALS}/router'
    `
    expect(collectImports(code, '/project/types.ts')).toEqual([
      {entry: 'sanity', name: 'useClient'},
    ])
  })

  test('parses TSX', () => {
    const code = `
      import {useClient} from 'sanity'
      export function Tool(props: {title: string}) {
        return <div title={props.title as string}>{String(useClient)}</div>
      }
    `
    expect(collectImports(code, '/project/Tool.tsx?v=123')).toEqual([
      {entry: 'sanity', name: 'useClient'},
    ])
  })

  test('ignores other packages, look-alike specifiers, side-effect imports and require()', () => {
    const code = `
      import {useClient} from 'sanity-plugin-foo'
      import {definePlugin} from '@sanity/sanity'
      import 'sanity/structure'
      const internals = require('${INTERNALS}')
    `
    expect(collectImports(code, '/project/plugin.js')).toEqual([])
  })

  test('returns no imports for code it cannot parse', () => {
    expect(collectImports(`import {useClient} from 'sanity'\n<<<`, '/project/broken.js')).toEqual([
      {entry: 'sanity', name: 'useClient'},
    ])
    expect(collectImports(`import {`, '/project/broken.js')).toEqual([])
  })
})
