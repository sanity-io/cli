import jscodeshift from 'jscodeshift'
import {describe, expect, test} from 'vitest'

import {findPlugins, lineOf, optionAt} from '../../../../codemods/studioV7/config.js'
import {runConfigMigrations} from '../../../../codemods/studioV7/configMigrations/index.js'
import {
  type ConfigMigration,
  type StudioWorkspace,
} from '../../../../codemods/studioV7/configMigrations/types.js'
import {type Finding} from '../../../../codemods/studioV7/types.js'
import {withoutCoveredPluginFindings} from '../studioV7/findings.js'
import {pluginOptions} from '../studioV7/scheduledPublishing.js'

const j = jscodeshift.withParser('ts')

/** Renames `legacyOption` to `option`, on workspaces and on plugins. */
const legacyOption: ConfigMigration = {
  appliesTo: 'studioConfig',
  id: 'legacy-option',
  migrate: ({j, root, target, workspaces}) =>
    workspaces.flatMap((object) => {
      const property = optionAt(j, root, object, ['legacyOption'])?.property
      if (!property || !('key' in property)) return []
      property.key = j.identifier('option')
      return [{action: 'applied', line: lineOf(property), message: `Renamed it on the ${target}.`}]
    }),
  outside: ({paths}, {plugin}) =>
    paths.includes('legacyOption')
      ? `Rename \`legacyOption\` to \`option\`${plugin ? ' in the plugin' : ''}.`
      : undefined,
  plugins: true,
  pr: 1,
}

function run(source: string, file: string, loaded?: StudioWorkspace[], migration = legacyOption) {
  const root = j(source)
  const findings = runConfigMigrations(
    j,
    root,
    file,
    loaded ? {studioWorkspaces: JSON.stringify(loaded)} : {},
    [migration],
  )
  return {
    findings: findings.map(({action, line, loaded, message, plugin}) => ({
      action,
      line,
      message,
      ...(loaded ? {loaded} : {}),
      ...(plugin ? {plugin} : {}),
    })),
    output: root.toSource(),
  }
}

function workspace(name: string, plugins: StudioWorkspace['plugins']): StudioWorkspace {
  return {
    index: 0,
    name,
    paths: ['name', 'plugins'],
    plugins,
    scheduledPublishing: {install: false},
  }
}

describe('findPlugins', () => {
  test('finds the object definePlugin is given, directly, by name or from a function', () => {
    const root = j(`import {definePlugin} from 'sanity'

const options = {name: 'by-name', legacyOption: true}

export const direct = definePlugin({name: 'direct'})
export const byName = definePlugin(options)
export const arrow = definePlugin((config: {x: boolean}) => ({name: 'arrow'}))
export const block = definePlugin(function () {
  return {name: 'block'}
})
export const unread = definePlugin(makeOptions())
`)

    expect(findPlugins(j, root).map(({name}) => name)).toEqual([
      'direct',
      'by-name',
      'arrow',
      'block',
    ])
  })

  test('ignores a definePlugin that is not from sanity', () => {
    const root = j(`import {definePlugin} from './local'

export const plugin = definePlugin({name: 'local'})
`)

    expect(findPlugins(j, root)).toEqual([])
  })
})

describe('options plugins set', () => {
  test('migrates a plugin a module builds, and names it in the finding', () => {
    const {findings, output} = run(
      `import {definePlugin} from 'sanity'

export const shared = definePlugin({name: 'shared', legacyOption: false})
`,
      '/p/plugins/shared.ts',
    )

    expect(output).toContain("definePlugin({name: 'shared', option: false})")
    expect(findings).toEqual([
      {action: 'applied', line: 3, message: 'Renamed it on the plugin.', plugin: 'shared'},
    ])
  })

  test('leaves plugins alone for a migration that does not take them', () => {
    const {findings, output} = run(
      `import {definePlugin} from 'sanity'

export const shared = definePlugin({name: 'shared', legacyOption: false})
`,
      '/p/plugins/shared.ts',
      undefined,
      {...legacyOption, plugins: undefined},
    )

    expect(output).toContain('legacyOption: false')
    expect(findings).toEqual([])
  })

  test('reports a plugin the loaded config shows, once for the workspaces that use it', () => {
    const {findings} = run(
      `import {defineConfig} from 'sanity'
import {fromPackage} from 'some-sanity-plugin'

export default defineConfig([
  {name: 'a', plugins: [fromPackage()]},
  {name: 'b', plugins: [fromPackage()]},
])
`,
      '/p/sanity.config.ts',
      [
        workspace('a', [{name: 'from-package', paths: ['legacyOption']}]),
        {...workspace('b', [{name: 'from-package', paths: ['legacyOption']}]), index: 1},
      ],
    )

    expect(findings).toEqual([
      {
        action: 'manual',
        line: 5,
        loaded: true,
        message:
          'The `from-package` plugin, which the `a` and `b` workspaces use, sets options Studio v7 changes. Rename `legacyOption` to `option` in the plugin.',
        plugin: 'from-package',
      },
    ])
  })

  test('reports nothing for a plugin that sets none of the options', () => {
    const {findings} = run(
      `import {defineConfig} from 'sanity'

export default defineConfig({name: 'a', plugins: []})
`,
      '/p/sanity.config.ts',
      [workspace('a', [{name: 'tool', paths: ['tools']}])],
    )

    expect(findings).toEqual([])
  })
})

describe('pluginOptions', () => {
  test('lists every plugin a workspace uses, nested ones too, without its name or plugins', () => {
    expect(
      pluginOptions([
        {
          beta: {comments: {v2: false}},
          name: 'outer',
          plugins: [{document: {unstable_comments: {enabled: false}}, name: 'inner'}],
        },
        {name: 'only-a-name'},
        'not a plugin',
      ]),
    ).toEqual([
      {name: 'outer', paths: ['beta', 'beta.comments', 'beta.comments.v2']},
      {
        name: 'inner',
        paths: ['document', 'document.unstable_comments', 'document.unstable_comments.enabled'],
      },
    ])
  })
})

/** A config finding, as the transform writes it. */
function finding(overrides: Partial<Finding>): Finding {
  return {
    action: 'manual',
    file: '/p/sanity.config.ts',
    line: 1,
    message: '',
    migration: 'legacy-option',
    pr: 1,
    type: 'config',
    ...overrides,
  } as Finding
}

describe('withoutCoveredPluginFindings', () => {
  test("drops the loaded config's finding when the plugin's source has one", () => {
    const fromSource = finding({action: 'applied', file: '/p/shared.ts', plugin: 'shared'})
    const fromPackage = finding({loaded: true, plugin: 'from-package'})

    expect(
      withoutCoveredPluginFindings([
        finding({loaded: true, plugin: 'shared'}),
        fromSource,
        fromPackage,
      ]),
    ).toEqual([fromSource, fromPackage])
  })

  test('keeps it when the source finding is from another migration', () => {
    const findings = [
      finding({loaded: true, plugin: 'shared'}),
      finding({migration: 'other', plugin: 'shared'}),
    ]

    expect(withoutCoveredPluginFindings(findings)).toEqual(findings)
  })
})
