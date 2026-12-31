import {describe, expect, test} from 'vitest'

import {type InterfaceArtifact, viewArtifacts} from '../artifact.js'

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

  test('produces nothing for a window view', () => {
    expect(viewArtifacts([view({surface: 'window'})])).toEqual([])
  })
})
