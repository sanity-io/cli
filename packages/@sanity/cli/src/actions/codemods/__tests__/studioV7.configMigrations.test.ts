import {mkdtempSync, readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'

import jscodeshift from 'jscodeshift'
import {describe, expect, test} from 'vitest'

import {migrate} from '../../../../codemods/studioV7.js'
import {type StudioWorkspace} from '../../../../codemods/studioV7/configMigrations/types.js'
import {indexExports} from '../../../../codemods/studioV7/imports.js'
import {type ConfigFinding, type Finding} from '../../../../codemods/studioV7/types.js'

const index = indexExports({
  moved: [
    {
      from: 'sanity/desk',
      internal: false,
      kind: 'runtime',
      name: 'deskTool',
      note: 'Moved to `sanity/structure` as `structureTool`.',
      to: 'sanity/structure',
      toName: 'structureTool',
    },
  ],
  packages: {pinned: {}},
  removed: [
    {
      from: 'sanity',
      kind: 'runtime',
      name: 'createAuthStore',
      note: 'Pass its options to `auth` instead.',
    },
  ],
  source: {generatedAt: '', manifestCommit: '', range: ''},
})

function run(source: string, file = '/p/sanity.config.ts', loaded?: StudioWorkspace[]) {
  const reportPath = path.join(mkdtempSync(path.join(tmpdir(), 'studio-v7-')), 'report.jsonl')
  const api = {j: jscodeshift, jscodeshift, report: () => {}, stats: () => {}}
  const options = loaded
    ? {reportPath, studioWorkspaces: JSON.stringify(loaded)}
    : {reportPath, scheduledPublishing: 'no'}
  const output = migrate({path: file, source}, api, options, index)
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
    messages: config.map(({message}) => message),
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

  test('removes beta.comments that chose the Comments API (sanity#15817)', () => {
    const {findings, output} = run(`import {defineConfig} from 'sanity'

export default defineConfig({name: 'default', beta: {comments: {v2: true}}})
`)

    expect(output).not.toContain('comments')
    expect(findings).toEqual(['applied beta-comments:3'])
  })

  test('keeps the legacy comments beta.comments chose otherwise (sanity#15817)', () => {
    const {findings, messages, output} = run(`import {defineConfig} from 'sanity'

export default defineConfig({name: 'default', beta: {comments: {v2: false}, form: {}}})
`)

    expect(output?.replaceAll(/\s+/g, ' ')).toContain('comments: { legacy: true }')
    expect(output).not.toContain('v2')
    expect(findings).toEqual(['applied beta-form-create:3', 'applied beta-comments:3'])
    expect(messages[1]).toContain('Remove it to switch to the Comments API')
  })

  test('leaves beta.comments it cannot read for the user (sanity#15817)', () => {
    const {findings} = run(`import {defineConfig} from 'sanity'

export default defineConfig({name: 'default', beta: {comments: {v2: useV2}}})
`)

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
    expect(findings).toEqual(['applied workspace-sources:10', 'applied structure-tool-source:16'])
  })

  test('removes structureTool source where a plugin module configures it, and a renamed deskTool', () => {
    const structure = run(
      `import {structureTool} from 'sanity/structure'

export const structure = structureTool({source: 'default', title: 'Content'})
`,
      '/p/plugins/structure.ts',
    )
    const desk = run(
      `import {deskTool} from 'sanity/desk'

export const desk = deskTool({source: 'default'})
`,
      '/p/plugins/desk.ts',
    )

    expect(structure.output?.replaceAll(/\s+/g, '')).toContain("structureTool({title:'Content'})")
    expect(structure.findings).toEqual(['applied structure-tool-source:3'])
    expect(desk.output).toContain('structureTool()')
    expect(desk.output).not.toContain('source')
    expect(desk.findings).toEqual(['applied structure-tool-source:3'])
  })

  test("says to check structureTool options it can't read", () => {
    const {findings, output} = run(
      `import {structureTool} from 'sanity/structure'
import {options} from './options'

export const structure = structureTool(options)
`,
      '/p/plugins/structure.ts',
    )

    expect(output).toBeUndefined()
    expect(findings).toEqual(['manual structure-tool-source:4'])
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

/** A workspace as `prepare` loads it, with the options it sets. */
const loaded = (name: string, paths: string[], index = 0): StudioWorkspace => ({
  index,
  name,
  paths,
  scheduledPublishing: {install: false},
})

describe('workspaces the codemod cannot edit', () => {
  test('lists what each migration says applies, from the options the workspace sets', () => {
    const {findings, messages} = run(
      `import {defineConfig} from 'sanity'
import {workspaces} from './workspaces'

export default defineConfig(workspaces)
`,
      '/p/sanity.config.ts',
      [
        loaded('main', [
          'unstable_tasks',
          'document.unstable_comments',
          'beta.comments',
          'beta.form',
          'beta.eventsAPI.documents',
          'beta.reactActivityMode',
          'unstable_sources',
        ]),
        loaded('docs', ['name', 'tasks'], 1),
      ],
    )

    expect(findings).toEqual([
      'manual workspace-sources:0',
      'manual unstable-tasks:0',
      'manual document-comments:0',
      'manual beta-form-create:0',
      'manual events-api-documents:0',
      'manual react-activity-mode:0',
      'manual beta-comments:0',
    ])
    expect(messages.every((message) => message.includes('the `main` workspace'))).toBe(true)
    expect(messages[1]).toContain('Rename `unstable_tasks` to `tasks`.')
  })

  test('applies its migrations to a factory and a .map callback', () => {
    const {findings, output} = run(
      `import {defineConfig} from 'sanity'

const workspace = (name: string) => ({name, plugins: [], unstable_tasks: {enabled: false}})

export default defineConfig([
  workspace('main'),
  ...['a', 'b'].map((name) => ({name, plugins: [], beta: {form: {enabled: true}}})),
])
`,
      '/p/sanity.config.ts',
      [
        loaded('main', ['unstable_tasks']),
        loaded('a', ['beta.form'], 1),
        loaded('b', ['beta.form'], 2),
      ],
    )

    expect(output).toContain('tasks: {enabled: false}')
    expect(output).not.toContain('beta')
    // Every workspace was placed, the spread one by position, so nothing is left to report
    expect(findings.filter((finding) => finding.startsWith('manual'))).toEqual([])
  })

  test('migrates plugin options in a module that is not the studio config', () => {
    const {findings, output} = run(
      `import {visionTool} from '@sanity/vision'

export const plugins = [visionTool({beta: {redesign: true}})]
`,
      '/p/plugins.ts',
    )

    expect(output).toContain('visionTool()')
    expect(findings).toEqual(['applied vision-beta:3'])
  })
})

describe('options written in bindings', () => {
  test('removes beta options a const holds', () => {
    const {findings, output} = run(`import {defineConfig} from 'sanity'

const beta = {form: {enabled: true}, comments: {v2: false}}

export default defineConfig({name: 'default', plugins: [], beta})
`)

    // Both left `beta` empty, so it goes, and the workspace keeps the legacy comments
    expect(output).not.toContain('const beta')
    expect(output?.replaceAll(/\s+/g, ' ')).toContain('comments: { legacy: true }')
    expect(findings).toEqual(['applied beta-form-create:3', 'applied beta-comments:3'])
  })

  test('renames a document option a const holds', () => {
    const {output} = run(`import {defineConfig} from 'sanity'

const document = {unstable_comments: {enabled: false}}

export default defineConfig({name: 'default', plugins: [], document})
`)

    expect(output).toContain('const document = {comments: {enabled: false}}')
  })

  test('migrates a const several workspaces spread in, once', () => {
    const {findings, output} = run(`import {defineConfig} from 'sanity'

const shared = {plugins: [], unstable_tasks: {enabled: false}, beta: {reactActivityMode: 'off', form: {}}}

export default defineConfig([{...shared, name: 'a'}, {...shared, name: 'b'}])
`)

    expect(output).toContain(
      "const shared = {plugins: [], tasks: {enabled: false}, reactActivityMode: 'off'}",
    )
    expect(findings).toEqual([
      'applied unstable-tasks:3',
      'applied beta-form-create:3',
      'applied react-activity-mode:3',
    ])
  })

  test('removes plugin options a const holds', () => {
    const {output} = run(`import {defineConfig} from 'sanity'
import {visionTool} from '@sanity/vision'

const visionOptions = {defaultApiVersion: '2024-01-01', beta: {redesign: true}}

export default defineConfig({name: 'default', plugins: [visionTool(visionOptions)]})
`)

    expect(output?.replaceAll(/\s+/g, ' ')).toContain(
      "const visionOptions = { defaultApiVersion: '2024-01-01' }",
    )
  })

  test('leaves a const other code reads, and the loaded config says what to change', () => {
    const {findings, output} = run(
      `import {defineConfig} from 'sanity'

export const beta = {form: {enabled: true}}

export default defineConfig({name: 'default', plugins: [], beta})
`,
      '/p/sanity.config.ts',
      [loaded('default', ['name', 'plugins', 'beta', 'beta.form', 'beta.form.enabled'])],
    )

    expect(output).toBeUndefined()
    expect(findings).toEqual(['manual beta-form-create:5'])
  })

  test('reports an option an imported object spreads in', () => {
    const {findings, messages} = run(
      `import {defineConfig} from 'sanity'
import {defaults} from './defaults'

export default defineConfig({...defaults, name: 'default', plugins: []})
`,
      '/p/sanity.config.ts',
      [loaded('default', ['name', 'plugins', 'unstable_tasks', 'unstable_tasks.enabled'])],
    )

    expect(findings).toEqual(['manual unstable-tasks:4'])
    expect(messages[0]).toBe(
      "The `default` workspace gets options from code the codemod can't follow, such as a spread, an import or a function call. Rename `unstable_tasks` to `tasks`.",
    )
  })
})

describe('beta options several workspaces share', () => {
  test('moves them to every workspace that names the shared beta, and drops it', () => {
    const {findings, output} = run(`import {defineConfig} from 'sanity'

const sharedBeta = {comments: {v2: false}, reactActivityMode: {enabled: false}}

export default defineConfig([
  {name: 'a', plugins: [], beta: sharedBeta},
  {name: 'b', plugins: [], beta: sharedBeta},
  {name: 'c', plugins: []},
])
`)

    expect(output).not.toContain('sharedBeta')
    expect(output).not.toContain('beta')
    // One of each per workspace that shared it, and none for the workspace that didn't
    expect(output?.match(/reactActivityMode: \{\s*enabled: false,?\s*\}/g)).toHaveLength(2)
    expect(output?.match(/comments: \{\s*legacy: true,?\s*\}/g)).toHaveLength(2)
    expect(output).toContain("{name: 'c', plugins: []}")
    expect(findings).toEqual(['applied react-activity-mode:3', 'applied beta-comments:3'])
  })

  test('removes beta.comments from every workspace that shares it, when they used the Comments API', () => {
    const {output} = run(`import {defineConfig} from 'sanity'

const sharedBeta = {comments: {v2: true}}

export default defineConfig([
  {name: 'a', plugins: [], beta: sharedBeta},
  {name: 'b', plugins: [], beta: sharedBeta},
])
`)

    expect(output).not.toContain('beta')
    expect(output).not.toContain('comments')
  })

  test('leaves them when one of the workspaces already sets the option', () => {
    const {findings, messages, output} = run(`import {defineConfig} from 'sanity'

const sharedBeta = {comments: {v2: false}, reactActivityMode: {enabled: false}}

export default defineConfig([
  {name: 'a', plugins: [], beta: sharedBeta},
  {name: 'b', plugins: [], beta: sharedBeta, comments: {enabled: false}, reactActivityMode: {enabled: true}},
])
`)

    expect(output).toBeUndefined()
    expect(findings).toEqual(['manual react-activity-mode:3', 'manual beta-comments:3'])
    expect(messages[0]).toContain('A workspace that shares this `beta` already sets')
    expect(messages[1]).toContain('which 2 workspaces share')
  })
})

describe('createAuthStore (sanity#16046)', () => {
  test('passes its options to auth, and drops the import', () => {
    const {findings, output} = run(`import {createAuthStore, defineConfig} from 'sanity'

export default defineConfig({
  name: 'default',
  projectId: 'p',
  dataset: 'd',
  auth: createAuthStore({projectId: 'p', dataset: 'd', loginMethod: 'token', redirectOnSingle: true}),
})
`)

    expect(output).toMatchInlineSnapshot(`
      "import {defineConfig} from 'sanity'

      export default defineConfig({
        name: 'default',
        projectId: 'p',
        dataset: 'd',
        auth: {
          loginMethod: 'token',
          redirectOnSingle: true,
        },
      })
      "
    `)
    expect(findings).toEqual(['applied create-auth-store:7'])
  })

  test('reports a project or dataset that differs from the workspace', () => {
    const {findings, messages, output} = run(`import {createAuthStore, defineConfig} from 'sanity'

export default defineConfig({
  name: 'default',
  projectId: 'abc12345',
  dataset: 'staging',
  auth: createAuthStore({projectId: 'zzz99999', dataset: 'production', loginMethod: 'token'}),
})
`)

    expect(output).not.toContain('zzz99999')
    expect(findings).toEqual(['applied create-auth-store:7', 'manual create-auth-store:7'])
    expect(messages[1]).toBe(
      "`createAuthStore` was given a different project or dataset than the workspace: `projectId` is `'zzz99999'`, where the workspace has `'abc12345'`; `dataset` is `'production'`, where the workspace has `'staging'`. Studio v7 signs in to the workspace's project and dataset, and `auth` can't name another, so sign-in now uses the workspace's. Check that's the project and dataset editors should sign in to.",
    )
  })

  test.each([
    ['the same strings', "'abc12345'", "'abc12345'"],
    ['a const both read', 'projectId', 'projectId'],
    ['the same expression', 'process.env.PROJECT_ID!', 'process.env.PROJECT_ID!'],
  ])('reports nothing more when both have %s', (_, workspace, given) => {
    const {findings} = run(`import {createAuthStore, defineConfig} from 'sanity'

const projectId = 'abc12345'

export default defineConfig({name: 'default', projectId: ${workspace}, dataset: 'd', auth: createAuthStore({projectId: ${given}, dataset: 'd'})})
`)

    expect(findings).toEqual(['applied create-auth-store:5'])
  })

  test("says when it can't tell whether they match", () => {
    const {findings, messages} = run(`import {createAuthStore, defineConfig} from 'sanity'

export default defineConfig({name: 'default', projectId: process.env.PROJECT_ID!, dataset: 'd', auth: createAuthStore({projectId: process.env.AUTH_PROJECT_ID!, dataset: 'd'})})
`)

    expect(findings).toEqual(['applied create-auth-store:3', 'manual create-auth-store:3'])
    expect(messages[1]).toContain(
      "couldn't tell whether the `projectId` given to `createAuthStore` is the workspace's",
    )
  })

  test('leaves options auth may not take for the user', () => {
    const {findings, output} = run(`import {createAuthStore, defineConfig} from 'sanity'

export default defineConfig({name: 'default', auth: createAuthStore({clientFactory: makeClient})})
`)

    expect(output).toBeUndefined()
    expect(findings).toEqual(['manual create-auth-store:3'])
  })
})

describe('presentation previewUrl by name (sanity#16575)', () => {
  test('reports a function the file declares, and one it cannot see', () => {
    const {findings, messages} = run(`import {defineConfig} from 'sanity'
import {presentationTool} from '@sanity/presentation'
import {resolveUrl} from './urls'

const previewUrl = ({client}: {client: unknown}) => '/preview'
function draftUrl() {
  return '/draft'
}

export default defineConfig({
  name: 'default',
  plugins: [
    presentationTool({previewUrl}),
    presentationTool({previewUrl: draftUrl}),
    presentationTool({previewUrl: resolveUrl}),
    presentationTool({previewUrl: '/static'}),
  ],
})
`)

    expect(findings).toEqual([
      'manual presentation-preview-url:13',
      'manual presentation-preview-url:14',
      'manual presentation-preview-url:15',
    ])
    expect(messages[2]).toContain("comes from code the codemod can't see")
  })
})

describe('useValidationStatus requirePublishedReferences (sanity#16066)', () => {
  const file = '/p/src/actions/PublishAction.tsx'

  test('reports each call that passes the boolean, under any local name', () => {
    const {findings, messages, output} = run(
      `import {useValidationStatus} from 'sanity'
import {useValidationStatus as useStatus} from 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver/lazy'

export function useBoth(id: string, type: string) {
  const published = useValidationStatus(id, type, true)
  const draft = useStatus(id, type, false)
  return [published, draft]
}
`,
      file,
    )

    expect(output).toBeUndefined()
    expect(findings).toEqual([
      'manual validation-status-published-references:5',
      'manual validation-status-published-references:6',
    ])
    expect(messages[0]).toBe(
      "Studio v7 ignores the third argument of `useValidationStatus` (`requirePublishedReferences`): validation sees saved changes only, whether it's `true` or `false`. Remove it. In a document action or input that should react to edits before they're saved, pass `{listener: 'document'}` instead.",
    )
  })

  test('hedges for a third argument it cannot read', () => {
    const {findings, messages} = run(
      `import {useValidationStatus} from 'sanity'

export const useStatus = (id: string, type: string, strict: boolean) =>
  useValidationStatus(id, type, strict)
`,
      file,
    )

    expect(findings).toEqual(['manual validation-status-published-references:4'])
    expect(messages[0]).toMatch(/^If the third argument of `useValidationStatus` is the/)
  })

  test('leaves calls without the boolean, and a hook of the same name from elsewhere', () => {
    const {findings} = run(
      `import {useValidationStatus} from 'sanity'
import {useValidationStatus as useOwnStatus} from './validation'

const options = {listener: 'document'} as const

export function useStatuses(id: string, type: string) {
  return [
    useValidationStatus(id, type),
    useValidationStatus(id, type, {listener: 'document'}),
    useValidationStatus(id, type, {listener: 'document'} as const),
    useValidationStatus(id, type, {listener: 'document'} satisfies {listener: 'document'}),
    useValidationStatus(id, type, ({listener: 'document'})),
    useValidationStatus(id, type, options),
    useOwnStatus(id, type, true),
  ]
}
`,
      file,
    )

    expect(findings).toEqual([])
  })
})

describe('options plugins set', () => {
  test('migrates the options a plugin module sets, and reports what a plugin cannot set', () => {
    const {findings, messages, output} = run(
      `import {definePlugin} from 'sanity'

export const shared = definePlugin({
  name: 'shared-settings',
  beta: {comments: {v2: false}, eventsAPI: {documents: true}, reactActivityMode: {enabled: false}},
  document: {unstable_comments: {enabled: false}},
  scheduledDrafts: {enabled: true},
})
`,
      '/p/plugins/shared.ts',
    )

    expect(output).toMatchInlineSnapshot(`
      "import {definePlugin} from 'sanity'

      export const shared = definePlugin({
        name: 'shared-settings',
        beta: {
          comments: {v2: false},
        },
        document: {comments: {enabled: false}},
        scheduledDrafts: {enabled: true},
        reactActivityMode: {enabled: false},
      })
      "
    `)
    expect(findings).toEqual([
      'applied document-comments:6',
      'applied events-api-documents:5',
      'applied react-activity-mode:5',
      'manual beta-comments:5',
    ])
    expect(messages[3]).toContain('set `comments: {legacy: true}` on each one')
  })

  test('removes beta.comments from a plugin that used the Comments API', () => {
    const {findings, output} = run(
      `import {definePlugin} from 'sanity'

export const shared = definePlugin(() => ({name: 'shared', beta: {comments: {v2: true}}}))
`,
      '/p/plugins/shared.ts',
    )

    expect(output?.replaceAll(/\s+/g, ' ')).toContain("definePlugin(() => ({ name: 'shared' }))")
    expect(findings).toEqual(['applied beta-comments:3'])
  })

  test('migrates a plugin the studio config builds next to the workspace', () => {
    const {findings, output} = run(`import {defineConfig, definePlugin} from 'sanity'

const inline = definePlugin({name: 'inline', beta: {reactActivityMode: {enabled: false}}})

export default defineConfig({name: 'default', plugins: [inline()]})
`)

    expect(output).toContain("definePlugin({name: 'inline', reactActivityMode: {enabled: false}})")
    expect(findings).toEqual(['applied react-activity-mode:3'])
  })

  test('reports the options a plugin from elsewhere sets, by what changes for editors', () => {
    const {findings, messages} = run(
      `import {defineConfig} from 'sanity'
import {settings} from 'sanity-plugin-settings'

export default defineConfig([
  {name: 'a', plugins: [settings()]},
  {name: 'b', plugins: [settings()]},
])
`,
      '/p/sanity.config.ts',
      [
        {
          ...loaded('a', ['name', 'plugins']),
          plugins: [
            {
              name: 'settings',
              paths: [
                'beta.comments',
                'beta.comments.v2',
                'beta.form',
                'document.unstable_comments',
                'document.unstable_comments.enabled',
              ],
            },
          ],
        },
        {
          ...loaded('b', ['name', 'plugins'], 1),
          plugins: [{name: 'settings', paths: ['document.unstable_comments']}],
        },
      ],
    )

    // `beta.form` changes nothing for editors, so it goes unreported
    expect(findings).toEqual(['manual document-comments:5', 'manual beta-comments:5'])
    expect(messages).toEqual([
      'The `settings` plugin, which the `a` and `b` workspaces use, sets options Studio v7 changes. Studio v7 ignores its `document.unstable_comments`. If the plugin is your code, rename it to `document.comments`. If it comes from a package, update the package, or set `document.comments` on the workspace, which wins over a plugin.',
      "The `settings` plugin, which the `a` workspace uses, sets options Studio v7 changes. Studio v7 ignores its `beta.comments`: the Comments API is the default. Unless it sets `v2: true`, each of these workspaces that doesn't set `beta.comments` itself used the legacy comments: set `comments: {legacy: true}` on it to keep them. If the plugin is your code, also remove `beta.comments` from it.",
    ])
  })
})
