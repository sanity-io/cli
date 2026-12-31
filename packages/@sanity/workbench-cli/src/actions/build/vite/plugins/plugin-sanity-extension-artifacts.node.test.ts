import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import {type ResolvedConfig} from 'vite'
import {afterEach, describe, expect, it} from 'vitest'

import {workbenchArtifacts} from '../../artifact.js'
import {sanityExtensionArtifacts} from './plugin-sanity-extension-artifacts.js'

const tmpRoots: string[] = []

function makeRoot(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ext-artifacts-'))
  tmpRoots.push(root)
  return root
}

function runConfigResolved(
  plugin: ReturnType<typeof sanityExtensionArtifacts>,
  root: string,
): void {
  const hook = plugin.configResolved
  const handler = typeof hook === 'function' ? hook : hook?.handler
  handler?.call(
    // The plugin only reads `root` off the resolved config.
    {} as never,
    {root} as ResolvedConfig,
  )
}

afterEach(() => {
  for (const root of tmpRoots.splice(0)) {
    fs.rmSync(root, {force: true, recursive: true})
  }
})

describe('sanityExtensionArtifacts', () => {
  it('writes one artifact per view, importing the view relative to the artifact', () => {
    const root = makeRoot()
    runConfigResolved(
      sanityExtensionArtifacts({
        artifacts: workbenchArtifacts({
          views: [
            {name: 'feed', src: './src/panel.tsx', surface: 'panel', title: 'feed'},
            {name: 'agent', size: 'large', src: './src/tile.tsx', surface: 'tile', title: 'agent'},
            {name: 'library', src: './src/picker.tsx', surface: 'asset_source', title: 'library'},
          ],
        }),
      }),
      root,
    )

    const viewsDir = path.join(root, '.sanity/federation/views')
    expect(fs.readdirSync(path.join(viewsDir, 'feed'))).toEqual(['panel.js'])
    expect(fs.readdirSync(path.join(viewsDir, 'agent'))).toEqual(['tile.js'])
    expect(fs.readdirSync(path.join(viewsDir, 'library'))).toEqual(['asset_source.js'])

    const panel = fs.readFileSync(path.join(viewsDir, 'feed/panel.js'), 'utf8')
    // From .sanity/federation/views/feed/panel.js back up to <root>/src/panel.tsx.
    expect(panel).toContain('import view from "../../../../src/panel.tsx"')
    // The artifact is its own HMR boundary so view edits hot-reload in place
    // instead of triggering a full page reload.
    expect(panel).toContain('import.meta.hot.accept')
  })

  it('aliases the worker bus client the generated worker imports', () => {
    const plugin = sanityExtensionArtifacts({artifacts: []})
    const config = typeof plugin.config === 'function' ? plugin.config : plugin.config?.handler
    expect(config?.call({} as never, {}, {} as never)).toEqual({
      optimizeDeps: {exclude: ['@sanity/workbench-cli/_internal_worker_bus']},
      resolve: {
        alias: {
          '@sanity/workbench-cli/_internal_worker_bus': expect.stringMatching(
            /[/\\]_exports[/\\]_internal_worker_bus\.js$/,
          ),
        },
      },
    })
  })

  it('writes nothing when no views are declared', () => {
    const root = makeRoot()
    runConfigResolved(sanityExtensionArtifacts({artifacts: workbenchArtifacts({views: []})}), root)
    expect(fs.existsSync(path.join(root, '.sanity/federation/views'))).toBe(false)
  })

  it('emits a worker bundle and loader for each web worker', () => {
    const root = makeRoot()
    runConfigResolved(
      sanityExtensionArtifacts({
        artifacts: workbenchArtifacts({
          views: [],
          webWorkers: [{name: 'unread', src: './src/worker.ts', title: 'unread', type: 'worker'}],
        }),
      }),
      root,
    )

    const dir = path.join(root, '.sanity/federation/services/unread')
    expect(fs.readdirSync(dir).toSorted()).toEqual(['index.js', 'worker.js'])

    const worker = fs.readFileSync(path.join(dir, 'worker.js'), 'utf8')
    expect(worker).toContain('import worker from "../../../../src/worker.ts"')
  })
})
