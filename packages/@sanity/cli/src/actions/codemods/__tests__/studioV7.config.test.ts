import {mkdtempSync, readFileSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'

import jscodeshift, {type Program} from 'jscodeshift'
import {describe, expect, test} from 'vitest'

import {migrate} from '../../../../codemods/studioV7.js'
import {configFileOf} from '../../../../codemods/studioV7/config.js'
import {indexExports} from '../../../../codemods/studioV7/imports.js'
import {type Finding} from '../../../../codemods/studioV7/types.js'

const index = indexExports({
  moved: [],
  packages: {pinned: {}},
  removed: [],
  source: {generatedAt: '', manifestCommit: '', range: ''},
})

/** A loaded workspace, as `prepare` describes it: whether it gets the plugin, and its options. */
interface WorkspaceDecision {
  index: number
  install: boolean
  name: string

  format?: string
  paths?: string[]
}

/** Runs the transform with an answer (`all`, `none`, names), or with the loaded workspaces. */
function run(source: string, answer: string | WorkspaceDecision[], file = '/p/sanity.config.ts') {
  const reportPath = path.join(mkdtempSync(path.join(tmpdir(), 'studio-v7-')), 'report.jsonl')
  const api = {j: jscodeshift, jscodeshift, report: () => {}, stats: () => {}}
  const options =
    typeof answer === 'string'
      ? {reportPath, scheduledPublishing: answer}
      : {
          reportPath,
          studioWorkspaces: JSON.stringify(
            answer.map(({format, index, install, name, paths = []}) => ({
              index,
              name,
              paths,
              scheduledPublishing: {install, ...(format ? {format} : {})},
            })),
          ),
        }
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

  return {findings, output}
}

/** A studio config that imports from the scheduled publishing plugin with `imports`. */
const withPluginImports = (imports: string) => `import {defineConfig} from 'sanity'
${imports}

export type Plugin = ReturnType<typeof scheduledPublishing>

export default defineConfig({name: 'default', plugins: [], scheduledPublishing: {enabled: true}})
`

/** How many times the output calls the plugin. */
const pluginCalls = (output: string | undefined) =>
  output?.match(/scheduledPublishing\(\)/g)?.length

const SINGLE = `import {defineConfig} from 'sanity'
import {structureTool} from 'sanity/structure'

export default defineConfig({
  name: 'default',
  scheduledPublishing: {enabled: true, inputDateTimeFormat: 'MM/dd/yyyy h:mm a'},
  plugins: [structureTool()],
})
`

/** Every name the file binds at the top level, to catch a duplicate the parser lets through. */
function topLevelBindings(source: string): string[] {
  const program = jscodeshift.withParser('ts')(source).get().node.program as Program
  return program.body.flatMap((statement) => {
    if (statement.type === 'ImportDeclaration') {
      return (statement.specifiers ?? []).map((specifier) => String(specifier.local?.name))
    }
    if (statement.type === 'VariableDeclaration') {
      return statement.declarations.flatMap((declarator) =>
        'id' in declarator && declarator.id.type === 'Identifier' ? [declarator.id.name] : [],
      )
    }
    return []
  })
}

describe('configFileOf', () => {
  test.each([
    ['/p/sanity.config.ts', 'studioConfig'],
    ['/p/sanity.config.mjs', 'studioConfig'],
    ['/p/sanity.config.jsx', 'studioConfig'],
    ['/p/sanity.cli.ts', 'cliConfig'],
    ['/p/sanity.cli.cjs', 'cliConfig'],
    ['/p/src/config.ts', undefined],
    ['/p/sanity.config.test.ts', undefined],
  ])('%s is %s', (file, expected) => {
    expect(configFileOf(file)).toBe(expected)
  })
})

describe('scheduled publishing config migration', () => {
  test('removes the option when the studio does not need scheduled publishing', () => {
    const {findings, output} = run(SINGLE, 'no')

    expect(output).toMatchInlineSnapshot(`
      "import {defineConfig} from 'sanity'
      import {structureTool} from 'sanity/structure'

      export default defineConfig({
        name: 'default',
        plugins: [structureTool()],
      })
      "
    `)
    expect(findings).toEqual([
      {
        action: 'applied',
        file: '/p/sanity.config.ts',
        line: 6,
        message: 'Removed the `scheduledPublishing` option, which Studio v7 ignores.',
        migration: 'scheduled-publishing',
        pr: 17_102,
        type: 'config',
      },
    ])
  })

  test('replaces the option with the plugin when the studio needs it', () => {
    expect(run(SINGLE, 'yes').output).toMatchInlineSnapshot(`
      "import {defineConfig} from 'sanity'
      import {structureTool} from 'sanity/structure'
      import {scheduledPublishing} from '@sanity/scheduled-publishing'

      export default defineConfig({
        name: 'default',
        plugins: [structureTool(), scheduledPublishing({
          inputDateTimeFormat: 'MM/dd/yyyy h:mm a',
        })],
        scheduledDrafts: {
          enabled: false,
        },
      })
      "
    `)
  })

  test('adds the plugin to every workspace, adding `plugins` where it is missing', () => {
    const {output} = run(
      `import {defineConfig} from 'sanity'
import {structureTool} from 'sanity/structure'

const staging = {name: 'staging', basePath: '/staging'}

export default defineConfig([
  {name: 'production', basePath: '/production', plugins: [structureTool()]},
  staging,
])
`,
      'yes',
    )

    expect(output).toMatchInlineSnapshot(`
      "import {defineConfig} from 'sanity'
      import {structureTool} from 'sanity/structure'
      import {scheduledPublishing} from '@sanity/scheduled-publishing'

      const staging = {
        name: 'staging',
        basePath: '/staging',
        plugins: [scheduledPublishing()],
        scheduledDrafts: {
          enabled: false,
        },
      }
      export default defineConfig([
        {
          name: 'production',
          basePath: '/production',
          plugins: [structureTool(), scheduledPublishing()],
          scheduledDrafts: {
            enabled: false,
          },
        },
        staging,
      ])
      "
    `)
  })

  test('keeps the plugins a workspace spreads in from a top-level const', () => {
    const {findings, output} = run(
      `import {defineConfig} from 'sanity'
import {structureTool} from 'sanity/structure'

const base = {plugins: [structureTool()]}
const shared = {...base, projectId: 'abc'}
const plain = {projectId: 'abc'}

export default defineConfig([
  {...shared, name: 'a', basePath: '/a', scheduledPublishing: {inputDateTimeFormat: 'p'}},
  {...plain, name: 'b', basePath: '/b'},
])
`,
      'yes',
    )

    expect(output).toMatchInlineSnapshot(`
      "import {defineConfig} from 'sanity'
      import {structureTool} from 'sanity/structure'
      import {scheduledPublishing} from '@sanity/scheduled-publishing'

      const base = {plugins: [structureTool()]}
      const shared = {...base, projectId: 'abc'}
      const plain = {projectId: 'abc'}

      export default defineConfig([
        {
          ...shared,
          name: 'a',
          basePath: '/a',
          plugins: [...shared.plugins, scheduledPublishing({
            inputDateTimeFormat: 'p',
          })],
          scheduledDrafts: {
            enabled: false,
          },
        },
        {
          ...plain,
          name: 'b',
          basePath: '/b',
          plugins: [scheduledPublishing()],
          scheduledDrafts: {
            enabled: false,
          },
        },
      ])
      "
    `)
    expect(
      findings.map((finding) => finding.type === 'config' && `${finding.action}:${finding.line}`),
    ).toEqual(['applied:9', 'applied:9', 'applied:10'])
  })

  test('leaves a workspace that spreads in a value it cannot read to the user, with its format', () => {
    const {findings, output} = run(
      `import {defineConfig} from 'sanity'
import {shared} from './shared'

export default defineConfig({...shared, name: 'a', scheduledPublishing: {inputDateTimeFormat: 'p'}})
`,
      'yes',
    )

    expect(output).toMatchInlineSnapshot(`
      "import {defineConfig} from 'sanity'
      import {shared} from './shared'

      export default defineConfig({
        ...shared,
        name: 'a'
      })
      "
    `)
    expect(findings.map((finding) => finding.type === 'config' && finding.action)).toEqual([
      'applied',
      'manual',
    ])
    expect(findings[1]?.type === 'config' && findings[1].message).toMatchInlineSnapshot(
      `"Add \`scheduledPublishing({inputDateTimeFormat: 'p'})\` to this workspace's \`plugins\`, and set \`scheduledDrafts: {enabled: false}\`: it spreads in a value the codemod can't read, which may set \`plugins\`."`,
    )
  })

  test('reads through defineConfig, and lets a workspace inherit the plugin from one it spreads in', () => {
    const {findings, output} = run(
      `import {defineConfig} from 'sanity'
import {structureTool} from 'sanity/structure'

const defaultWorkspace = defineConfig({name: 'default', plugins: [structureTool()]})

export default defineConfig([
  defaultWorkspace,
  {...defaultWorkspace, name: 'staging', basePath: '/staging'},
  {...defaultWorkspace, name: 'archive', basePath: '/archive'},
])
`,
      'default, staging',
    )

    expect(output).toMatchInlineSnapshot(`
      "import {defineConfig} from 'sanity'
      import {structureTool} from 'sanity/structure'
      import {scheduledPublishing} from '@sanity/scheduled-publishing'

      const defaultWorkspace = defineConfig({
        name: 'default',
        plugins: [structureTool(), scheduledPublishing()],
        scheduledDrafts: {
          enabled: false,
        },
      })

      export default defineConfig([
        defaultWorkspace,
        {...defaultWorkspace, name: 'staging', basePath: '/staging'},
        {...defaultWorkspace, name: 'archive', basePath: '/archive'},
      ])
      "
    `)
    expect(
      findings.map((finding) => finding.type === 'config' && `${finding.action}:${finding.line}`),
    ).toEqual(['applied:4', 'manual:9'])
  })

  test('adds the plugin only to the workspaces the answer names', () => {
    const {findings, output} = run(
      `import {defineConfig} from 'sanity'

export default defineConfig([
  {name: 'main', basePath: '/main', plugins: []},
  {name: 'preview', basePath: '/preview', plugins: []},
])
`,
      'main, missing',
    )

    expect(output).toMatchInlineSnapshot(`
      "import {defineConfig} from 'sanity'
      import {scheduledPublishing} from '@sanity/scheduled-publishing'

      export default defineConfig([
        {
          name: 'main',
          basePath: '/main',
          plugins: [scheduledPublishing()],
          scheduledDrafts: {
            enabled: false,
          },
        },
        {name: 'preview', basePath: '/preview', plugins: []},
      ])
      "
    `)
    expect(findings).toEqual([
      expect.objectContaining({action: 'applied', line: 4}),
      expect.objectContaining({action: 'manual', message: expect.stringContaining('`missing`')}),
    ])
  })

  test('adds the plugin to every workspace when the answer is all, as given', () => {
    const {output} = run(
      `import {defineConfig} from 'sanity'

export default defineConfig([
  {name: 'main', plugins: []},
  {name: 'preview', plugins: [], scheduledPublishing: {enabled: false}},
])
`,
      'all',
    )

    expect(output).toMatchInlineSnapshot(`
      "import {defineConfig} from 'sanity'
      import {scheduledPublishing} from '@sanity/scheduled-publishing'

      export default defineConfig([
        {
          name: 'main',
          plugins: [scheduledPublishing()],
          scheduledDrafts: {
            enabled: false,
          },
        },
        {name: 'preview', plugins: [scheduledPublishing()], scheduledDrafts: {
          enabled: false,
        }},
      ])
      "
    `)
  })

  describe('plugins spread in from elsewhere', () => {
    test.each([
      [
        'a const list',
        `const shared = [scheduledPublishing()]\n\nexport default defineConfig({name: 'default', plugins: [...shared, x()], scheduledPublishing: {enabled: true}})`,
      ],
      [
        'the plugins of a spread object',
        `const base = {plugins: [...[scheduledPublishing()], x()]}\n\nexport default defineConfig({...base, name: 'default', scheduledPublishing: {enabled: true}})`,
      ],
    ])('adds nothing when %s already has the plugin', (_, body) => {
      const {output} = run(
        `import {defineConfig} from 'sanity'\nimport {scheduledPublishing} from '@sanity/scheduled-publishing'\n\n${body}\n`,
        'all',
      )

      expect(pluginCalls(output)).toBe(1)
    })

    test('adds the plugin next to a list it cannot read, and says to check for a second one', () => {
      const {findings, output} = run(
        `import {defineConfig} from 'sanity'
import {sharedPlugins} from './plugins'

export default defineConfig({name: 'default', plugins: [...sharedPlugins, x()], scheduledPublishing: {enabled: true}})
`,
        'all',
      )

      expect(output).toContain('plugins: [...sharedPlugins, x(), scheduledPublishing()]')
      expect(findings).toContainEqual(
        expect.objectContaining({
          action: 'manual',
          message: expect.stringContaining("spread in a list the codemod can't read"),
        }),
      )
    })

    test('trusts the loaded config about a list it cannot read', () => {
      const {findings} = run(
        `import {defineConfig} from 'sanity'
import {sharedPlugins} from './plugins'

export default defineConfig({name: 'default', plugins: [...sharedPlugins, x()]})
`,
        [{index: 0, install: true, name: 'default'}],
      )

      expect(findings).not.toContainEqual(
        expect.objectContaining({message: expect.stringContaining("can't read")}),
      )
    })
  })

  describe('a file that imports from the plugin as types only', () => {
    test.each([
      ['import type', "import type {scheduledPublishing} from '@sanity/scheduled-publishing'"],
      ['an inline type', "import {type scheduledPublishing} from '@sanity/scheduled-publishing'"],
    ])('makes %s import of the plugin a value import, which the call needs', (_, imports) => {
      const {output} = run(withPluginImports(imports), 'all')

      expect(output).toContain("import {scheduledPublishing} from '@sanity/scheduled-publishing'\n")
      expect(output).toContain('plugins: [scheduledPublishing()]')
      const bindings = topLevelBindings(output!)
      expect(new Set(bindings).size).toBe(bindings.length)
    })

    test('moves the plugin out of an import type with other names, under its alias', () => {
      const {output} = run(
        `import {defineConfig} from 'sanity'
import type {Options, scheduledPublishing as sp} from '@sanity/scheduled-publishing'

export type Plugin = ReturnType<typeof sp>
export const options: Options = {}

export default defineConfig({name: 'default', plugins: [], scheduledPublishing: {enabled: true}})
`,
        'all',
      )

      expect(output).toContain(`import type {Options} from '@sanity/scheduled-publishing'
import {scheduledPublishing as sp} from '@sanity/scheduled-publishing'`)
      expect(output).toContain('plugins: [sp()]')
    })

    test('adds the plugin to an import of its types, as a value', () => {
      const {output} = run(
        `import {defineConfig} from 'sanity'
import {type Options} from '@sanity/scheduled-publishing'

export default defineConfig({name: 'default', plugins: [], scheduledPublishing: {enabled: true}})
`,
        'all',
      )

      expect(output).toContain(
        "import {type Options, scheduledPublishing} from '@sanity/scheduled-publishing'",
      )
    })
  })

  describe('a file that already uses the name `scheduledPublishing`', () => {
    const install = [{index: 0, install: true, name: 'default'}]

    test('imports the plugin under another name, and keeps the format the const held', () => {
      const {findings, output} = run(
        `import {defineConfig} from 'sanity'

const scheduledPublishing = {enabled: true, inputDateTimeFormat: 'dd/MM/yyyy'}

export default defineConfig({name: 'default', plugins: [], scheduledPublishing})
`,
        install,
      )

      expect(output).toMatchInlineSnapshot(`
        "import {defineConfig} from 'sanity'
        import {scheduledPublishing as scheduledPublishingPlugin} from '@sanity/scheduled-publishing'

        const scheduledPublishing = {enabled: true, inputDateTimeFormat: 'dd/MM/yyyy'}

        export default defineConfig({name: 'default', plugins: [scheduledPublishingPlugin({
          inputDateTimeFormat: 'dd/MM/yyyy'
        })], scheduledDrafts: {
          enabled: false
        }})
        "
      `)
      const bindings = topLevelBindings(output!)
      expect(new Set(bindings).size).toBe(bindings.length)
      expect(findings).toEqual([
        expect.objectContaining({action: 'applied', message: expect.stringContaining('Removed')}),
        expect.objectContaining({
          action: 'manual',
          message: expect.stringContaining('Nothing reads `scheduledPublishing`'),
        }),
        expect.objectContaining({
          action: 'applied',
          message: expect.stringContaining('imported as `scheduledPublishingPlugin`'),
        }),
      ])
    })

    test('does not clash with an import of the same name from elsewhere', () => {
      const {output} = run(
        `import {defineConfig} from 'sanity'
import {scheduledPublishing} from './shared'

export default defineConfig({name: 'default', plugins: [], scheduledPublishing})
`,
        install,
      )

      expect(output).toContain(
        "import {scheduledPublishing as scheduledPublishingPlugin} from '@sanity/scheduled-publishing'",
      )
      expect(output).toContain('plugins: [scheduledPublishingPlugin()]')
      const bindings = topLevelBindings(output!)
      expect(new Set(bindings).size).toBe(bindings.length)
    })

    test('does not call a const the config still reads', () => {
      const {findings, output} = run(
        `import {defineConfig} from 'sanity'

const scheduledPublishing = process.env.SANITY_STUDIO_SCHEDULING === 'on'
const scheduledPublishingPlugin = 'taken too'

export default defineConfig({
  name: 'default',
  plugins: [],
  title: scheduledPublishing ? scheduledPublishingPlugin : 'Studio',
})
`,
        install,
      )

      expect(output).toContain('plugins: [scheduledPublishingPlugin2()]')
      expect(output).toContain('title: scheduledPublishing ? scheduledPublishingPlugin :')
      expect(
        findings.some(
          (finding) => 'message' in finding && finding.message.startsWith('Nothing reads'),
        ),
      ).toBe(false)
    })

    test('does not let a parameter shadow the import', () => {
      const {output} = run(
        `import {defineConfig} from 'sanity'

function workspace(scheduledPublishing: boolean) {
  return {name: scheduledPublishing ? 'on' : 'off'}
}

export default defineConfig({...workspace(true), name: 'default', plugins: []})
`,
        install,
      )

      expect(output).toContain('plugins: [scheduledPublishingPlugin()]')
    })

    test('keeps the plain name when nothing else uses it', () => {
      const {output} = run(SINGLE, install)

      expect(output).toContain("import {scheduledPublishing} from '@sanity/scheduled-publishing'")
    })
  })

  describe('workspaces built by a local function or .map', () => {
    const FACTORY = `import {defineConfig} from 'sanity'

function workspace(name: string, dataset: string) {
  return {
    name,
    dataset,
    plugins: [],
    scheduledPublishing: {inputDateTimeFormat: 'dd/MM/yyyy'},
  }
}

export default defineConfig([workspace('main', 'production'), workspace('blog', 'blog')])
`

    test('migrates the object a factory returns, for every workspace it builds', () => {
      const {findings, output} = run(FACTORY, [
        {index: 0, install: true, name: 'main'},
        {index: 1, install: true, name: 'blog'},
      ])

      expect(output).toMatchInlineSnapshot(`
        "import {defineConfig} from 'sanity'
        import {scheduledPublishing} from '@sanity/scheduled-publishing'

        function workspace(name: string, dataset: string) {
          return {
            name,
            dataset,
            plugins: [scheduledPublishing({
              inputDateTimeFormat: 'dd/MM/yyyy',
            })],
            scheduledDrafts: {
              enabled: false,
            },
          }
        }

        export default defineConfig([workspace('main', 'production'), workspace('blog', 'blog')])
        "
      `)
      expect(
        findings.filter((finding) => 'action' in finding && finding.action === 'manual'),
      ).toEqual([])
    })

    test('leaves the plugin out of a factory whose workspaces disagree, and says so', () => {
      const {findings, output} = run(FACTORY, [
        {index: 0, install: true, name: 'main'},
        {index: 1, install: false, name: 'blog'},
      ])

      // The option goes either way: v7 ignores it
      expect(output).not.toContain('scheduledPublishing')
      expect(findings).toContainEqual(
        expect.objectContaining({
          action: 'manual',
          message: expect.stringContaining('comes from code it shares'),
        }),
      )
    })

    test('migrates the object a .map callback returns, by position over a spelled-out list', () => {
      const {output} = run(
        `import {defineConfig} from 'sanity'

const datasets = ['production', 'staging']

export default defineConfig(
  datasets.map((dataset) => ({
    name: dataset,
    dataset,
    plugins: [],
    scheduledPublishing: {enabled: true},
  })),
)
`,
        [
          {index: 0, install: true, name: 'production'},
          {index: 1, install: true, name: 'staging'},
        ],
      )

      expect(output).toMatchInlineSnapshot(`
        "import {defineConfig} from 'sanity'
        import {scheduledPublishing} from '@sanity/scheduled-publishing'

        const datasets = ['production', 'staging']

        export default defineConfig(
          datasets.map((dataset) => ({
            name: dataset,
            dataset,
            plugins: [scheduledPublishing()],
            scheduledDrafts: {
              enabled: false,
            },
          })),
        )
        "
      `)
    })

    test('still removes the option in a .map over a list it cannot see, and reports the plugin', () => {
      const {findings, output} = run(
        `import {defineConfig} from 'sanity'
import {datasets} from './datasets'

export default defineConfig(datasets.map((dataset) => ({name: dataset, dataset, plugins: [], scheduledPublishing: {}})))
`,
        [
          {index: 0, install: true, name: 'production'},
          {index: 1, install: false, name: 'staging'},
        ],
      )

      expect(output).not.toContain('scheduledPublishing')
      expect(findings).toContainEqual(
        expect.objectContaining({
          action: 'manual',
          message: expect.stringContaining("couldn't find the `production` workspace"),
        }),
      )
    })

    test('places the workspaces of a spread list by position', () => {
      const {findings, output} = run(
        `import {defineConfig} from 'sanity'

export default defineConfig([
  {name: 'main', plugins: []},
  ...['a', 'b'].map((name) => ({name, plugins: [], scheduledPublishing: {enabled: true}})),
])
`,
        [
          {index: 0, install: false, name: 'main'},
          {index: 1, install: true, name: 'a'},
          {index: 2, install: true, name: 'b'},
        ],
      )

      expect(output).toContain('plugins: [scheduledPublishing()]')
      expect(
        findings.filter((finding) => 'action' in finding && finding.action === 'manual'),
      ).toEqual([])
    })

    test('tells what to do for a workspace another module builds', () => {
      const {findings} = run(
        `import {defineConfig} from 'sanity'
import {workspaces} from './workspaces'

export default defineConfig(workspaces)
`,
        [
          {
            format: 'dd/MM/yyyy',
            index: 0,
            install: true,
            name: 'main',
            paths: ['name', 'scheduledPublishing', 'scheduledPublishing.enabled'],
          },
          {index: 1, install: false, name: 'blog', paths: ['name', 'scheduledPublishing']},
          {index: 2, install: false, name: 'docs', paths: ['name']},
        ],
      )

      expect(findings.map((finding) => 'message' in finding && finding.message)).toEqual([
        'The codemod couldn\'t find the `main` workspace in this file: another module or code it can\'t follow builds it. Remove its `scheduledPublishing` option, which Studio v7 ignores. Add `scheduledPublishing({inputDateTimeFormat: "dd/MM/yyyy"})` from `@sanity/scheduled-publishing` to its `plugins`, and set `scheduledDrafts: {enabled: false}` on it.',
        "The codemod couldn't find the `blog` workspace in this file: another module or code it can't follow builds it. Remove its `scheduledPublishing` option, which Studio v7 ignores.",
      ])
    })

    test('does not follow a function with several returns', () => {
      const {output} = run(
        `import {defineConfig} from 'sanity'

function workspace(name: string) {
  if (name === 'a') return {name, plugins: [], scheduledPublishing: {}}
  return {name, plugins: []}
}

export default defineConfig([workspace('a')])
`,
        [{index: 0, install: false, name: 'a'}],
      )

      expect(output).toBeUndefined()
    })
  })

  test('reads the loaded workspaces from the file prepare writes', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'studio-v7-'))
    const workspacesPath = path.join(dir, 'workspaces.json')
    writeFileSync(
      workspacesPath,
      JSON.stringify([{index: 0, name: 'a', paths: [], scheduledPublishing: {install: true}}]),
    )
    const api = {j: jscodeshift, jscodeshift, report: () => {}, stats: () => {}}
    const output = migrate(
      {path: '/p/sanity.config.ts', source: SINGLE},
      api,
      {reportPath: path.join(dir, 'report.jsonl'), studioWorkspacesPath: workspacesPath},
      index,
    )

    expect(output).toContain('scheduledPublishing({')
  })

  describe('what it can only partly decide', () => {
    test('flags an `enabled` it cannot evaluate for every environment', () => {
      const {findings} = run(
        `import {defineConfig} from 'sanity'

const isProd = process.env.NODE_ENV === 'production'

export default defineConfig({name: 'a', plugins: [], scheduledPublishing: {enabled: isProd}})
`,
        [{index: 0, install: false, name: 'a'}],
      )

      expect(findings).toContainEqual(
        expect.objectContaining({
          action: 'manual',
          line: 5,
          message: expect.stringContaining('`enabled: isProd`'),
        }),
      )
    })

    test('says drafts were turned off only when it turned them off', () => {
      const {findings, output} = run(
        `import {defineConfig} from 'sanity'

export default defineConfig([
  {name: 'on', plugins: [], scheduledDrafts: {enabled: true}},
  {name: 'off', plugins: [], scheduledDrafts: {enabled: false}},
  {name: 'unset', plugins: []},
])
`,
        [
          {index: 0, install: true, name: 'on'},
          {index: 1, install: true, name: 'off'},
          {index: 2, install: true, name: 'unset'},
        ],
      )

      const messages = findings.map((finding) => 'message' in finding && finding.message)
      expect(output).toContain(
        "{name: 'on', plugins: [scheduledPublishing()], scheduledDrafts: {enabled: true}}",
      )
      expect(messages).toEqual([
        "Added `scheduledPublishing()` from `@sanity/scheduled-publishing` to the workspace's plugins.",
        'This workspace sets `scheduledDrafts` without turning it off, so it shows two Schedule actions: scheduled drafts and the plugin. Set `scheduledDrafts: {enabled: false}` unless editors need both.',
        "Added `scheduledPublishing()` from `@sanity/scheduled-publishing` to the workspace's plugins. Scheduled drafts were already off, so the plugin's Schedule action is the only one.",
        "Added `scheduledPublishing()` from `@sanity/scheduled-publishing` to the workspace's plugins, and turned scheduled drafts off so the plugin's Schedule action is the only one.",
      ])
    })
  })

  describe('options written in a binding', () => {
    test('removes the option where a shared const sets it, keeping each workspace its format', () => {
      const {findings, output} = run(
        `import {defineConfig} from 'sanity'

const shared = {plugins: [], scheduledPublishing: {inputDateTimeFormat: 'dd/MM/yyyy'}}

export default defineConfig([{...shared, name: 'a'}, {...shared, name: 'b'}])
`,
        [
          {index: 0, install: true, name: 'a'},
          {index: 1, install: true, name: 'b'},
        ],
      )

      expect(output).toMatchInlineSnapshot(`
        "import {defineConfig} from 'sanity'
        import {scheduledPublishing} from '@sanity/scheduled-publishing'

        const shared = {
          plugins: []
        }
        export default defineConfig([{
          ...shared,
          name: 'a',
          plugins: [...shared.plugins, scheduledPublishing({
            inputDateTimeFormat: 'dd/MM/yyyy'
          })],
          scheduledDrafts: {
            enabled: false
          }
        }, {
          ...shared,
          name: 'b',
          plugins: [...shared.plugins, scheduledPublishing({
            inputDateTimeFormat: 'dd/MM/yyyy'
          })],
          scheduledDrafts: {
            enabled: false
          }
        }])
        "
      `)
      expect(
        findings.filter((finding) => 'message' in finding && finding.message.startsWith('Removed')),
      ).toHaveLength(1)
    })

    test('leaves a const a method call reads, such as a log', () => {
      const {output} = run(
        `import {defineConfig} from 'sanity'

const shared = {plugins: [], scheduledPublishing: {enabled: true}}
console.log(shared)

export default defineConfig({...shared, name: 'a'})
`,
        [{index: 0, install: false, name: 'a'}],
      )

      expect(output).toBeUndefined()
    })

    test('leaves a const that other code reads too, and says what to change', () => {
      const {findings, output} = run(
        `import {defineConfig} from 'sanity'

export const shared = {plugins: [], scheduledPublishing: {enabled: true}}

export default defineConfig({...shared, name: 'a'})
`,
        [{index: 0, install: false, name: 'a', paths: ['plugins', 'scheduledPublishing']}],
      )

      expect(output).toBeUndefined()
      expect(findings).toEqual([
        expect.objectContaining({
          action: 'manual',
          line: 5,
          message:
            "The `a` workspace gets options from code the codemod can't follow, such as a spread, an import or a function call. Remove its `scheduledPublishing` option, which Studio v7 ignores.",
        }),
      ])
    })

    test('reports an option an imported object spreads in, and nothing it could see', () => {
      const {findings} = run(
        `import {defineConfig} from 'sanity'
import {defaults} from './defaults'

export default defineConfig({...defaults, name: 'a', plugins: []})
`,
        [{index: 0, install: false, name: 'a', paths: ['name', 'plugins', 'scheduledPublishing']}],
      )

      expect(findings).toEqual([
        expect.objectContaining({
          action: 'manual',
          message: expect.stringContaining('Remove its `scheduledPublishing` option'),
        }),
      ])
    })
  })

  describe('per-workspace decisions', () => {
    test('finds workspaces by name, including a top-level const', () => {
      const {findings, output} = run(
        `import {defineConfig} from 'sanity'

const MAIN = 'main'

export default defineConfig([
  {name: MAIN, plugins: [], scheduledPublishing: {enabled: true}},
  {name: 'preview', plugins: []},
])
`,
        [
          {index: 0, install: true, name: 'main'},
          {index: 1, install: false, name: 'preview'},
        ],
      )

      expect(output).toMatchInlineSnapshot(`
        "import {defineConfig} from 'sanity'
        import {scheduledPublishing} from '@sanity/scheduled-publishing'

        const MAIN = 'main'

        export default defineConfig([
          {name: MAIN, plugins: [scheduledPublishing()], scheduledDrafts: {
            enabled: false,
          }},
          {name: 'preview', plugins: []},
        ])
        "
      `)
      expect(findings.map((finding) => finding.type === 'config' && finding.action)).toEqual([
        'applied',
        'applied',
      ])
    })

    test('takes the only workspace for the only decision, even without a name', () => {
      const {output} = run(
        `import {defineConfig} from 'sanity'

export default defineConfig({plugins: []})
`,
        [{index: 0, install: true, name: 'default'}],
      )

      expect(output).toContain('plugins: [scheduledPublishing()]')
    })

    test('finds workspaces by position when their names come from the environment', () => {
      const {output} = run(
        `import {defineConfig} from 'sanity'

export default defineConfig([
  {name: process.env.SANITY_STUDIO_A, plugins: []},
  {name: process.env.SANITY_STUDIO_B, plugins: []},
])
`,
        [
          {index: 0, install: false, name: 'a'},
          {index: 1, install: true, name: 'b'},
        ],
      )

      expect(output).toMatchInlineSnapshot(`
        "import {defineConfig} from 'sanity'
        import {scheduledPublishing} from '@sanity/scheduled-publishing'

        export default defineConfig([
          {name: process.env.SANITY_STUDIO_A, plugins: []},
          {
            name: process.env.SANITY_STUDIO_B,
            plugins: [scheduledPublishing()],
            scheduledDrafts: {
              enabled: false,
            },
          },
        ])
        "
      `)
    })

    test('reports a workspace to install that it cannot find, and still removes the option', () => {
      const {findings, output} = run(
        `import {defineConfig} from 'sanity'
import {others} from './workspaces'

export default defineConfig([...others, {name: process.env.SANITY_STUDIO_NAME, plugins: [], scheduledPublishing: {}}])
`,
        [
          {index: 0, install: false, name: 'shared'},
          {index: 1, install: true, name: 'blog'},
        ],
      )

      expect(output).not.toContain('scheduledPublishing')
      expect(findings).toEqual([
        expect.objectContaining({action: 'applied'}),
        expect.objectContaining({
          action: 'manual',
          message: expect.stringContaining("couldn't find the `blog` workspace"),
        }),
      ])
    })

    test('only removes the option when no workspace gets the plugin', () => {
      const {output} = run(SINGLE, [{index: 0, install: false, name: 'default'}])

      expect(output).not.toContain('scheduledPublishing')
      expect(output).not.toContain('@sanity/scheduled-publishing')
    })
  })

  test('changes nothing on a second run', () => {
    const first = run(SINGLE, 'all').output!

    expect(run(first, 'all')).toEqual({findings: [], output: undefined})
  })

  test('finds a workspace exported without defineConfig', () => {
    const {output} = run(
      `import type {Config} from 'sanity'

const config = {name: 'default', plugins: []} satisfies Config
export default config
`,
      'yes',
    )

    expect(output).toContain(`import {scheduledPublishing} from '@sanity/scheduled-publishing'`)
    expect(output).toContain(`plugins: [scheduledPublishing()]`)
  })

  test('does not add the plugin twice', () => {
    const source = `import {scheduledPublishing as schedule} from '@sanity/scheduled-publishing'
import {defineConfig} from 'sanity'

export default defineConfig({name: 'default', plugins: [schedule()]})
`

    expect(run(source, 'yes')).toEqual({findings: [], output: undefined})
  })

  test('leaves plugins it cannot edit for the user', () => {
    const {findings, output} = run(
      `import {defineConfig} from 'sanity'
import {plugins} from './plugins'

export default defineConfig({name: 'default', plugins})
`,
      'yes',
    )

    expect(output).toBeUndefined()
    expect(findings).toEqual([
      expect.objectContaining({
        action: 'manual',
        line: 4,
        message: expect.stringContaining('only edits a plain array'),
      }),
    ])
  })

  test('asks the user to add the plugin when it finds no workspace', () => {
    const {findings} = run(`export {default} from './studio/config'\n`, 'yes')

    expect(findings).toEqual([
      expect.objectContaining({action: 'manual', line: 0, migration: 'scheduled-publishing'}),
    ])
  })

  test('only edits studio config files', () => {
    expect(run(SINGLE, 'yes', '/p/src/workspace.ts')).toEqual({findings: [], output: undefined})
  })
})
