import {mkdtempSync, readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'

import jscodeshift from 'jscodeshift'
import {describe, expect, test} from 'vitest'

import {migrate} from '../../../../codemods/studioV7.js'
import {configFileOf} from '../../../../codemods/studioV7/config.js'
import {indexExports} from '../../../../codemods/studioV7/imports.js'
import {type Finding} from '../../../../codemods/studioV7/types.js'

const index = indexExports({
  moved: [],
  removed: [],
  source: {generatedAt: '', manifestCommit: '', range: ''},
})

function run(source: string, scheduledPublishing: 'no' | 'yes', file = '/p/sanity.config.ts') {
  const reportPath = path.join(mkdtempSync(path.join(tmpdir(), 'studio-v7-')), 'report.jsonl')
  const api = {j: jscodeshift, jscodeshift, report: () => {}, stats: () => {}}
  const output = migrate({path: file, source}, api, {reportPath, scheduledPublishing}, index)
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

const SINGLE = `import {defineConfig} from 'sanity'
import {structureTool} from 'sanity/structure'

export default defineConfig({
  name: 'default',
  scheduledPublishing: {enabled: true, inputDateTimeFormat: 'MM/dd/yyyy h:mm a'},
  plugins: [structureTool()],
})
`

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

      import { scheduledPublishing } from '@sanity/scheduled-publishing';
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

      import { scheduledPublishing } from '@sanity/scheduled-publishing';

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

  test('leaves a workspace that spreads in another one to the user, since plugins may come from it', () => {
    const {findings, output} = run(
      `import {defineConfig} from 'sanity'
import {structureTool} from 'sanity/structure'

const shared = {plugins: [structureTool()]}

export default defineConfig([
  {...shared, name: 'a', basePath: '/a'},
  {...shared, name: 'b', basePath: '/b', plugins: [...shared.plugins]},
])
`,
      'yes',
    )

    expect(output).toMatchInlineSnapshot(`
      "import {defineConfig} from 'sanity'
      import {structureTool} from 'sanity/structure'

      import { scheduledPublishing } from '@sanity/scheduled-publishing';
      const shared = {plugins: [structureTool()]}

      export default defineConfig([
        {...shared, name: 'a', basePath: '/a'},
        {...shared, name: 'b', basePath: '/b', plugins: [...shared.plugins, scheduledPublishing()]},
      ])
      "
    `)
    expect(
      findings.map((finding) => finding.type === 'config' && `${finding.action}:${finding.line}`),
    ).toEqual(['manual:7', 'applied:8'])
  })

  test('finds a workspace exported without defineConfig', () => {
    const {output} = run(
      `import type {Config} from 'sanity'

const config = {name: 'default', plugins: []} satisfies Config
export default config
`,
      'yes',
    )

    expect(output).toContain(`import { scheduledPublishing } from '@sanity/scheduled-publishing';`)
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
