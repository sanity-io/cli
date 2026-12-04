import {mkdtempSync, readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'

import jscodeshift from 'jscodeshift'
import {describe, expect, test} from 'vitest'

import {migrate} from '../../../../codemods/studioV7.js'
import {indexExports} from '../../../../codemods/studioV7/imports.js'
import {type ConfigFinding, type Finding} from '../../../../codemods/studioV7/types.js'

const index = indexExports({
  moved: [],
  packages: {pinned: {}},
  removed: [],
  source: {generatedAt: '', manifestCommit: '', range: ''},
})

function run(source: string, file = '/p/sanity.config.ts') {
  const reportPath = path.join(mkdtempSync(path.join(tmpdir(), 'studio-v7-')), 'report.jsonl')
  const api = {j: jscodeshift, jscodeshift, report: () => {}, stats: () => {}}
  const output = migrate({path: file, source}, api, {reportPath, scheduledPublishing: 'no'}, index)
  let findings: Finding[] = []
  try {
    findings = readFileSync(reportPath, 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line))
  } catch {
    // No findings, no report
  }
  const config = findings.filter((finding): finding is ConfigFinding => finding.type === 'config')

  return {
    findings: config.map(({action, line, migration}) => `${action} ${migration}:${line}`),
    output,
  }
}

describe('unstable_tasks (sanity#16302)', () => {
  test('renames it to tasks', () => {
    const {findings, output} = run(`import {defineConfig} from 'sanity'

export default defineConfig({name: 'default', unstable_tasks: {enabled: false}})
`)

    expect(output).toMatchInlineSnapshot(`
      "import {defineConfig} from 'sanity'

      export default defineConfig({name: 'default', tasks: {enabled: false}})
      "
    `)
    expect(findings).toEqual(['applied unstable-tasks:3'])
  })

  test('leaves both for the user when tasks is set too', () => {
    const {findings, output} = run(`import {defineConfig} from 'sanity'

export default defineConfig({
  name: 'default',
  tasks: {enabled: true},
  unstable_tasks: {enabled: false},
})
`)

    expect(output).toBeUndefined()
    expect(findings).toEqual(['manual unstable-tasks:6'])
  })
})

describe('document.unstable_comments (sanity#14508)', () => {
  test('renames it to document.comments', () => {
    expect(
      run(`import {defineConfig} from 'sanity'

export default defineConfig({
  name: 'default',
  document: {unstable_comments: {enabled: (context) => context.documentType !== 'settings'}},
})
`).output,
    ).toMatchInlineSnapshot(`
      "import {defineConfig} from 'sanity'

      export default defineConfig({
        name: 'default',
        document: {comments: {enabled: (context) => context.documentType !== 'settings'}},
      })
      "
    `)
  })
})

describe('removed beta options (sanity#16297, sanity#13545)', () => {
  test('removes beta.form, beta.create and beta.eventsAPI.documents, keeping the rest', () => {
    const {findings, output} = run(`import {defineConfig} from 'sanity'

export default defineConfig({
  name: 'default',
  beta: {
    form: {enhancedObjectDialog: {enabled: true}},
    create: {startInCreateEnabled: false},
    eventsAPI: {documents: true, releases: true},
  },
})
`)

    expect(output).toMatchInlineSnapshot(`
      "import {defineConfig} from 'sanity'

      export default defineConfig({
        name: 'default',
        beta: {
          eventsAPI: {
            releases: true,
          },
        },
      })
      "
    `)
    expect(findings).toEqual([
      'applied beta-form-create:6',
      'applied beta-form-create:7',
      'applied events-api-documents:8',
    ])
  })

  test('removes beta once nothing is left in it', () => {
    expect(
      run(`import {defineConfig} from 'sanity'

export default defineConfig({name: 'default', beta: {eventsAPI: {documents: true}}})
`).output,
    ).toMatchInlineSnapshot(`
      "import {defineConfig} from 'sanity'

      export default defineConfig({
        name: 'default'
      })
      "
    `)
  })

  test('moves beta.reactActivityMode to the workspace (sanity#16209)', () => {
    const {findings, output} = run(`import {defineConfig} from 'sanity'

export default defineConfig({
  name: 'default',
  beta: {
    variants: {enabled: true},
    reactActivityMode: {enabled: false},
  },
})
`)

    expect(output).toMatchInlineSnapshot(`
      "import {defineConfig} from 'sanity'

      export default defineConfig({
        name: 'default',
        beta: {
          variants: {enabled: true},
        },
        reactActivityMode: {enabled: false},
      })
      "
    `)
    expect(findings).toEqual(['applied react-activity-mode:7'])
  })

  test('leaves beta.reactActivityMode for the user when the workspace sets it too', () => {
    const {findings, output} = run(`import {defineConfig} from 'sanity'

export default defineConfig({
  name: 'default',
  reactActivityMode: {enabled: true},
  beta: {reactActivityMode: {enabled: false}},
})
`)

    expect(output).toBeUndefined()
    expect(findings).toEqual(['manual react-activity-mode:6'])
  })

  test('leaves beta.comments for the user (sanity#15817)', () => {
    const {findings, output} = run(`import {defineConfig} from 'sanity'

export default defineConfig({name: 'default', beta: {comments: {v2: true}}})
`)

    expect(output).toBeUndefined()
    expect(findings).toEqual(['manual beta-comments:3'])
  })
})

describe('plugin options', () => {
  test('removes beta.redesign from visionTool (sanity#16020)', () => {
    expect(
      run(`import {visionTool} from '@sanity/vision'
import {defineConfig} from 'sanity'

export default defineConfig({
  name: 'default',
  plugins: [visionTool({defaultApiVersion: '2025-02-19', beta: {redesign: true}})],
})
`).output,
    ).toMatchInlineSnapshot(`
      "import {visionTool} from '@sanity/vision'
      import {defineConfig} from 'sanity'

      export default defineConfig({
        name: 'default',
        plugins: [visionTool({
          defaultApiVersion: '2025-02-19',
        })],
      })
      "
    `)
  })

  test('drops the options visionTool is left without', () => {
    expect(
      run(`import {visionTool} from '@sanity/vision'
import {defineConfig} from 'sanity'

export default defineConfig({name: 'default', plugins: [visionTool({beta: {redesign: true}})]})
`).output,
    ).toContain('plugins: [visionTool()]')
  })

  test('leaves a previewUrl function for the user (sanity#16575)', () => {
    const {findings, output} = run(`import {defineConfig} from 'sanity'
import {presentationTool} from 'sanity/presentation'

export default defineConfig({
  name: 'default',
  plugins: [
    presentationTool({previewUrl: async ({client}) => (await client.fetch('*')).url}),
    presentationTool({previewUrl: 'http://localhost:3000'}),
  ],
})
`)

    expect(output).toBeUndefined()
    expect(findings).toEqual(['manual presentation-preview-url:7'])
  })
})

describe('workspace sources (sanity#17028)', () => {
  test('moves a single source onto its workspace, as in the release notes', () => {
    const {findings, output} = run(`import {defineConfig} from 'sanity'
import {structureTool} from 'sanity/structure'

import {schemaTypes} from './schemaTypes'

export default defineConfig({
  name: 'default',
  projectId: 'abc',
  dataset: 'production',
  unstable_sources: [
    {
      name: 'default',
      projectId: 'abc',
      dataset: 'production',
      schema: {types: schemaTypes},
      plugins: [structureTool({source: 'default'})],
    },
  ],
})
`)

    expect(output).toMatchInlineSnapshot(`
      "import {defineConfig} from 'sanity'
      import {structureTool} from 'sanity/structure'

      import {schemaTypes} from './schemaTypes'

      export default defineConfig({
        name: 'default',
        projectId: 'abc',
        dataset: 'production',
        schema: {types: schemaTypes},
        plugins: [structureTool()],
      })
      "
    `)
    expect(findings).toEqual(['applied workspace-sources:10', 'applied workspace-sources:16'])
  })

  test.each([
    [
      'several sources',
      `[{name: 'a', schema: {types: []}}, {name: 'b', dataset: 'archive', schema: {types: []}}]`,
    ],
    ['a different dataset', `[{name: 'archive', dataset: 'archive', schema: {types: []}}]`],
    ['a variable', `sources`],
  ])('leaves %s for the user', (_, sources) => {
    const {findings, output} = run(`import {defineConfig} from 'sanity'

export default defineConfig({
  name: 'default',
  dataset: 'production',
  unstable_sources: ${sources},
})
`)

    expect(output).toBeUndefined()
    expect(findings).toEqual(['manual workspace-sources:6'])
  })
})

test('leaves the sources of a workspace that spreads in another one for the user (sanity#17028)', () => {
  const {findings, output} = run(`import {defineConfig} from 'sanity'
import {shared} from './shared'

export default defineConfig({
  ...shared,
  name: 'default',
  unstable_sources: [{name: 'default', schema: {types: []}}],
})
`)

  expect(output).toBeUndefined()
  expect(findings).toEqual(['manual workspace-sources:7'])
})

describe('GraphQL sources in sanity.cli (sanity#17028)', () => {
  test('drops a source that names its own workspace, and leaves others for the user', () => {
    const {findings, output} = run(
      `import {defineCliConfig} from 'sanity/cli'

export default defineCliConfig({
  graphql: [
    {id: 'production', workspace: 'default'},
    {id: 'archive', workspace: 'default', source: 'archive'},
    {id: 'staging', workspace: 'staging', source: 'staging'},
  ],
})
`,
      '/p/sanity.cli.ts',
    )

    expect(output).toMatchInlineSnapshot(`
      "import {defineCliConfig} from 'sanity/cli'

      export default defineCliConfig({
        graphql: [
          {id: 'production', workspace: 'default'},
          {id: 'archive', workspace: 'default', source: 'archive'},
          {
            id: 'staging',
            workspace: 'staging',
          },
        ],
      })
      "
    `)
    expect(findings).toEqual(['manual graphql-source:6', 'applied graphql-source:7'])
  })
})

test('changes nothing on a second run', () => {
  const source = `import {visionTool} from '@sanity/vision'
import {defineConfig} from 'sanity'

export default defineConfig({
  name: 'default',
  unstable_tasks: {enabled: false},
  document: {unstable_comments: {enabled: false}},
  beta: {form: {}, eventsAPI: {documents: true}},
  plugins: [visionTool({beta: {redesign: true}})],
})
`
  const first = run(source).output

  expect(first).toBeDefined()
  expect(run(first!).output).toBeUndefined()
})
