import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {build, type Plugin} from 'vite'
import {afterEach, beforeEach, describe, expect, test} from 'vitest'

import {INTERNALS_ENTRY} from '../../exportUsage/classify.js'
import {createExportUsageCollector} from '../../exportUsage/createExportUsageCollector.js'
import {sanityExportUsagePlugin} from '../plugin-sanity-export-usage.js'

describe('sanityExportUsagePlugin', () => {
  let root: string

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'sanity-export-usage-'))
    const pluginDir = path.join(root, 'node_modules', 'sanity-plugin-test')
    await mkdir(pluginDir, {recursive: true})
    await mkdir(path.join(root, 'src'), {recursive: true})

    await writeFile(
      path.join(pluginDir, 'package.json'),
      JSON.stringify({main: 'index.js', name: 'sanity-plugin-test', version: '1.2.3'}),
    )
    await writeFile(
      path.join(pluginDir, 'index.js'),
      `export {useDocumentPane} from '${INTERNALS_ENTRY}/structure'\n`,
    )
    await writeFile(
      path.join(root, 'src', 'Tool.tsx'),
      [
        `import {type SanityClient, useOldThing} from 'sanity'`,
        `import {Router} from '${INTERNALS_ENTRY}/router'`,
        `export const Tool = (props: {client: SanityClient}) => <Router value={useOldThing(props.client)} />`,
        '',
      ].join('\n'),
    )
    await writeFile(
      path.join(root, 'app.js'),
      [
        `import {useDocumentPane} from 'sanity-plugin-test'`,
        `import {Tool} from './src/Tool.tsx'`,
        `console.log(useDocumentPane, Tool, import('${INTERNALS_ENTRY}/lazy'))`,
        '',
      ].join('\n'),
    )
  })

  afterEach(async () => {
    await rm(root, {force: true, recursive: true})
  })

  async function buildFixture(plugins: Plugin[]) {
    await build({
      build: {
        minify: false,
        outDir: path.join(root, 'dist'),
        rolldownOptions: {
          external: [/^sanity(\/|$)/, /^react(\/|$)/],
          input: path.join(root, 'app.js'),
        },
        write: false,
      },
      configFile: false,
      logLevel: 'silent',
      plugins,
      root,
    })
  }

  test('records imports before later plugins rewrite them', {timeout: 60_000}, async () => {
    const collector = createExportUsageCollector({deprecated: {sanity: ['useOldThing']}})
    const aliasRewrite: Plugin = {
      enforce: 'pre',
      name: 'test:alias-rewrite',
      transform: (code) => code.replaceAll(INTERNALS_ENTRY, 'sanity/rewritten'),
    }

    await buildFixture([sanityExportUsagePlugin(collector), aliasRewrite])

    expect(collector.getUsage('7.0.0')).toEqual({
      imports: [
        {entry: 'sanity', importers: ['project'], kind: 'deprecated', name: 'useOldThing'},
        {entry: `${INTERNALS_ENTRY}/lazy`, importers: ['project'], kind: 'internal', name: '*'},
        {
          entry: `${INTERNALS_ENTRY}/router`,
          importers: ['project'],
          kind: 'internal',
          name: 'Router',
        },
        {
          entry: `${INTERNALS_ENTRY}/structure`,
          importers: ['sanity-plugin-test@1.2.3'],
          kind: 'internal',
          name: 'useDocumentPane',
        },
      ],
      sanityVersion: '7.0.0',
      version: 1,
    })
  })

  test('only applies to builds', () => {
    const plugin = sanityExportUsagePlugin(createExportUsageCollector({deprecated: {}}))
    expect(plugin.apply).toBe('build')
    expect(plugin.enforce).toBe('pre')
  })
})
