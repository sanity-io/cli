import {describe, expect, test} from 'vitest'

import {type InterfaceArtifact, viewArtifacts} from '../artifact.js'

// Test stub for the build-supplied `resolveImport` — turns an app `src` into a
// specifier relative to the artifact. The emitter only threads it through
// `JSON.stringify`, so the exact resolver shape isn't what these tests pin.
const resolveImport = (src: string) => `../../${src.replace('./', '')}`

const view = (overrides: Partial<InterfaceArtifact> = {}): InterfaceArtifact => ({
  name: 'feed',
  src: './src/feed.tsx',
  surface: 'panel',
  ...overrides,
})

describe('viewArtifacts', () => {
  test('exposes each view at views/<name>/<surface>', () => {
    const artifacts = viewArtifacts([
      view({name: 'feed', surface: 'panel'}),
      view({name: 'stats', surface: 'tile'}),
      view({name: 'browser', surface: 'asset_source'}),
    ])
    expect(artifacts.map((artifact) => artifact.expose)).toEqual([
      './views/feed/panel',
      './views/stats/tile',
      './views/browser/asset_source',
    ])
    expect(artifacts.map((artifact) => artifact.path)).toEqual([
      'views/feed/panel.js',
      'views/stats/tile.js',
      'views/browser/asset_source.js',
    ])
  })

  // The harness body itself is pinned by render-remote's own snapshot; here we
  // only assert what the artifact emitter threads into it: the view import, the
  // version export, and an HMR boundary.
  test('emits a render-contract module bound to the view behind an HMR boundary', () => {
    const [panel] = viewArtifacts([view({name: 'feed', src: './src/feed.tsx', surface: 'panel'})])
    const source = panel.source({resolveImport})
    expect(source).toContain('import view from "../../src/feed.tsx"')
    expect(source).toContain('export const version = 2')
    expect(source).toContain('if (import.meta.hot)')
  })

  test('produces nothing for a window view', () => {
    expect(viewArtifacts([view({surface: 'window'})])).toEqual([])
  })
})
