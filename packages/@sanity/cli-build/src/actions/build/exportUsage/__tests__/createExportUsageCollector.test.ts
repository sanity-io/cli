import {describe, expect, test} from 'vitest'

import {classify, INTERNALS_ENTRY} from '../classify.js'
import {createExportUsageCollector, MAX_REPORTED_IMPORTS} from '../createExportUsageCollector.js'

const deprecated = {
  sanity: ['useOldThing'],
  'sanity/structure': ['OldPane'],
}

describe('classify', () => {
  test.each([
    [INTERNALS_ENTRY, 'anything', 'internal'],
    [`${INTERNALS_ENTRY}/lazy`, 'useDocumentPane', 'internal'],
    [`${INTERNALS_ENTRY}_lookalike`, 'x', undefined],
    ['sanity', 'useOldThing', 'deprecated'],
    ['sanity/structure', 'OldPane', 'deprecated'],
    ['sanity/structure', 'useOldThing', undefined],
    ['sanity', 'useClient', undefined],
    ['sanity', 'hasOwnProperty', undefined],
    ['sanity/router', 'toString', undefined],
  ])('%s %s is %s', (entry, name, expected) => {
    expect(classify(entry, name, deprecated)).toBe(expected)
  })
})

describe('createExportUsageCollector', () => {
  test('reports internals and deprecated imports per importer', () => {
    const collector = createExportUsageCollector({deprecated})

    collector.add(
      `import {useClient, useOldThing} from 'sanity'\nimport {Pane} from '${INTERNALS_ENTRY}/structure'`,
      '/p/src/schema.tsx',
    )
    collector.add(
      `import {Pane} from '${INTERNALS_ENTRY}/structure'\nexport * from '${INTERNALS_ENTRY}'`,
      '/p/node_modules/.pnpm/plugin@1.0.0/node_modules/plugin/index.js',
    )

    expect(collector.getUsage('7.0.0')).toEqual({
      imports: [
        {entry: 'sanity', importers: ['project'], kind: 'deprecated', name: 'useOldThing'},
        {entry: INTERNALS_ENTRY, importers: ['plugin'], kind: 'internal', name: '*'},
        {
          entry: `${INTERNALS_ENTRY}/structure`,
          importers: ['plugin', 'project'],
          kind: 'internal',
          name: 'Pane',
        },
      ],
      sanityVersion: '7.0.0',
      version: 1,
    })
  })

  test('dedupes modules seen by more than one build', () => {
    const collector = createExportUsageCollector({deprecated: {}})
    const code = `import {Pane} from '${INTERNALS_ENTRY}'`
    collector.add(code, '/p/src/a.ts')
    collector.add(code, '/p/src/a.ts')
    collector.add(code, '/p/src/b.ts')

    expect(collector.getUsage('7.0.0').imports).toEqual([
      {entry: INTERNALS_ENTRY, importers: ['project'], kind: 'internal', name: 'Pane'},
    ])
  })

  test('skips sanity itself and virtual modules', () => {
    const collector = createExportUsageCollector({deprecated})
    const code = `import {Pane} from '${INTERNALS_ENTRY}'\nimport {useOldThing} from 'sanity'`
    collector.add(code, '/p/node_modules/sanity/lib/index.js')
    collector.add(code, '\0virtual:sanity')

    expect(collector.getUsage('7.0.0')).toEqual({imports: [], sanityVersion: '7.0.0', version: 1})
  })

  test('reports internals only without a deprecated list', () => {
    const collector = createExportUsageCollector({deprecated: {}})
    collector.add(
      `import {useOldThing} from 'sanity'\nimport {x} from '${INTERNALS_ENTRY}'`,
      '/p/a.ts',
    )

    expect(collector.getUsage('6.0.0').imports.map(({kind}) => kind)).toEqual(['internal'])
  })

  test('caps the number of reported imports', () => {
    const collector = createExportUsageCollector({deprecated: {}})
    const names = Array.from({length: MAX_REPORTED_IMPORTS + 1}, (_, i) => `name${i}`)
    collector.add(`import {${names.join(', ')}} from '${INTERNALS_ENTRY}'`, '/p/a.ts')

    const usage = collector.getUsage('7.0.0')
    expect(usage.imports).toHaveLength(MAX_REPORTED_IMPORTS)
    expect(usage.truncated).toBe(true)
  })
})
