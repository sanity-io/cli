import {type CliConfig} from '@sanity/cli-core'
import {describe, expect, test} from 'vitest'

import {type WorkbenchConfigValue} from '../../../contract.js'
import {defineDashboard, unstable_defineMediaLibrary} from '../../../defineApp.js'
import {deriveInterfaces} from '../../../deriveInterfaces.js'
import {deriveConfigEntries, deriveConfigs} from '../deriveConfigs.js'
import {workbenchApp} from './devTestHelpers.js'

function iconApp() {
  return workbenchApp({
    views: [
      {icon: './feed.png', name: 'feed', src: './src/Feed.tsx', surface: 'panel', title: 'Feed'},
      {
        dock: {order: 20},
        icon: './settings.png',
        name: 'settings',
        src: './src/Settings.tsx',
        surface: 'window',
        title: 'Settings',
      },
    ],
  })
}

describe('deriveInterfaces', () => {
  test('derives nothing for a non-branded app (no defineApplication)', () => {
    expect(deriveInterfaces({title: 'Plain'} as CliConfig['app'], {isApp: true})).toStrictEqual([])
    expect(deriveInterfaces(undefined, {isApp: true})).toStrictEqual([])
  })

  test('maps views to panel interfaces', () => {
    const app = workbenchApp({
      views: [{name: 'feed', src: './src/FeedPanel.tsx', surface: 'panel', title: 'feed'}],
    })
    expect(deriveInterfaces(app, {isApp: true})).toStrictEqual([
      {
        id: 'test-app-panel-feed',
        metadata: null,
        moduleId: 'views/feed',
        name: 'feed',
        src: './src/FeedPanel.tsx',
        surface: 'panel',
        title: 'feed',
        version: '2',
      },
    ])
  })

  test('maps asset_source views to asset_source interfaces', () => {
    const app = workbenchApp({
      views: [
        {name: 'library', src: './src/Picker.tsx', surface: 'asset_source', title: 'library'},
      ],
    })
    expect(deriveInterfaces(app, {isApp: true})).toStrictEqual([
      {
        id: 'test-app-asset_source-library',
        metadata: null,
        moduleId: 'views/library',
        name: 'library',
        src: './src/Picker.tsx',
        surface: 'asset_source',
        title: 'library',
        version: '2',
      },
    ])
  })

  test('maps tile views to tile interfaces, carrying size and order metadata', () => {
    const app = workbenchApp({
      views: [
        {
          name: 'agent',
          order: 100,
          size: 'large',
          src: './src/Tile.tsx',
          surface: 'tile',
          title: 'agent',
        },
      ],
    })
    expect(deriveInterfaces(app, {isApp: true})).toStrictEqual([
      {
        id: 'test-app-tile-agent',
        metadata: {order: 100, size: 'large'},
        moduleId: 'views/agent',
        name: 'agent',
        src: './src/Tile.tsx',
        surface: 'tile',
        title: 'agent',
        version: '2',
      },
    ])
  })

  test('maps a tile view without order to size-only metadata', () => {
    const app = workbenchApp({
      views: [
        {name: 'agent', size: 'small', src: './src/Tile.tsx', surface: 'tile', title: 'agent'},
      ],
    })
    expect(deriveInterfaces(app, {isApp: true})).toStrictEqual([
      {
        id: 'test-app-tile-agent',
        metadata: {size: 'small'},
        moduleId: 'views/agent',
        name: 'agent',
        src: './src/Tile.tsx',
        surface: 'tile',
        title: 'agent',
        version: '2',
      },
    ])
  })

  test('maps web workers to worker interfaces', () => {
    const app = workbenchApp({
      webWorkers: [{name: 'unread', src: './src/worker.ts', title: 'unread', type: 'worker'}],
    })
    expect(deriveInterfaces(app, {isApp: true})).toStrictEqual([
      {
        id: 'test-app-worker-unread',
        metadata: null,
        moduleId: 'services/unread',
        name: 'unread',
        src: './src/worker.ts',
        title: 'unread',
        type: 'worker',
        version: '1',
      },
    ])
  })

  test('derives a window interface from entry for an SDK app', () => {
    const app = workbenchApp({entry: './src/App.tsx', slug: 'my-app'})
    expect(deriveInterfaces(app, {isApp: true})).toStrictEqual([
      {
        id: 'my-app-window-my-app',
        metadata: null,
        moduleId: 'App',
        name: 'my-app',
        src: './src/App.tsx',
        surface: 'window',
        title: 'Test App',
        version: '1',
      },
    ])
  })

  test('titles the window with the passed appTitle, overriding the config title', () => {
    const app = workbenchApp({entry: './src/App.tsx', slug: 'my-app', title: 'Config Title'})
    expect(deriveInterfaces(app, {appTitle: 'Deploy Title', isApp: true})).toStrictEqual([
      {
        id: 'my-app-window-my-app',
        metadata: null,
        moduleId: 'App',
        name: 'my-app',
        src: './src/App.tsx',
        surface: 'window',
        title: 'Deploy Title',
        version: '1',
      },
    ])
  })

  test('titles the window after the slug when the app has no title', () => {
    const app = workbenchApp({entry: './src/App.tsx', slug: 'drop-desk', title: undefined})
    expect(deriveInterfaces(app, {isApp: true})).toMatchObject([{title: 'Drop Desk'}])
  })

  test('keys the id prefix and window name on name, not the slug address', () => {
    const app = workbenchApp({entry: './src/App.tsx', name: 'reviews', slug: 'reviews-host'})
    expect(deriveInterfaces(app, {isApp: true})).toStrictEqual([
      {
        id: 'reviews-window-reviews',
        metadata: null,
        moduleId: 'App',
        name: 'reviews',
        src: './src/App.tsx',
        surface: 'window',
        title: 'Test App',
        version: '1',
      },
    ])
  })

  test('inherits global placement metadata for panel and window views', () => {
    const app = workbenchApp({
      dock: {group: 'applications', order: 100},
      entry: './src/App.tsx',
      views: [
        {name: 'feed', src: './src/Feed.tsx', surface: 'panel', title: 'Feed'},
        {
          dock: {group: 'system'},
          name: 'settings',
          src: './src/Settings.tsx',
          surface: 'window',
          title: 'Settings',
        },
        {
          dock: {group: 'system', order: 20},
          name: 'inbox',
          src: './src/Inbox.tsx',
          surface: 'panel',
          title: 'Inbox',
        },
      ],
    })

    expect(
      deriveInterfaces(app, {isApp: true})
        .filter(
          (iface) =>
            'surface' in iface && (iface.surface === 'panel' || iface.surface === 'window'),
        )
        .map((iface) => ({metadata: iface.metadata, name: iface.name, surface: iface.surface})),
    ).toStrictEqual([
      {
        metadata: {dock: {group: 'applications', order: 100}},
        name: 'feed',
        surface: 'panel',
      },
      {
        metadata: {dock: {group: 'system', order: 100}},
        name: 'settings',
        surface: 'window',
      },
      {
        metadata: {dock: {group: 'system', order: 20}},
        name: 'inbox',
        surface: 'panel',
      },
      {
        metadata: {dock: {group: 'applications', order: 100}},
        name: 'test-app',
        surface: 'window',
      },
    ])
  })

  test("puts a local window or panel view's icon only in metadata.icon, like a deployed one", () => {
    expect(
      deriveInterfaces(iconApp(), {
        iconUrl: (path) => `http://localhost:3333/${path}`,
        isApp: true,
      }).map(({icon, metadata}) => ({icon, metadata})),
    ).toStrictEqual([
      {icon: undefined, metadata: {icon: 'http://localhost:3333/./feed.png'}},
      {
        icon: undefined,
        metadata: {dock: {order: 20}, icon: 'http://localhost:3333/./settings.png'},
      },
    ])
  })

  test('keeps the icon path out of metadata for a deploy to upload', () => {
    expect(
      deriveInterfaces(iconApp(), {isApp: true}).map(({icon, metadata}) => ({icon, metadata})),
    ).toStrictEqual([
      {icon: './feed.png', metadata: null},
      {icon: './settings.png', metadata: {dock: {order: 20}}},
    ])
  })

  test('stamps the moduleId a deploy would, so a local interface resolves like a deployed one', () => {
    const panelApp = workbenchApp({
      views: [{name: 'feed', src: './src/FeedPanel.tsx', surface: 'panel', title: 'feed'}],
      webWorkers: [{name: 'unread', src: './src/worker.ts', title: 'unread', type: 'worker'}],
    })
    expect(deriveInterfaces(panelApp, {isApp: true})?.map((iface) => iface.moduleId)).toStrictEqual(
      ['views/feed', 'services/unread'],
    )

    const entryApp = workbenchApp({
      entry: './src/App.tsx',
      webWorkers: [{name: 'unread', src: './src/worker.ts', title: 'unread', type: 'worker'}],
    })
    expect(deriveInterfaces(entryApp, {isApp: true})?.map((iface) => iface.moduleId)).toStrictEqual(
      ['services/unread', 'App'],
    )
  })

  test('carries null metadata on every interface (not yet populated)', () => {
    const app = workbenchApp({
      entry: './src/App.tsx',
      webWorkers: [{name: 'unread', src: './src/worker.ts', title: 'unread', type: 'worker'}],
    })
    expect(deriveInterfaces(app, {isApp: true})?.every((iface) => iface.metadata === null)).toBe(
      true,
    )
  })

  test('omits the window interface for a dock-only app (no entry)', () => {
    const app = workbenchApp({
      views: [{name: 'feed', src: './src/FeedPanel.tsx', surface: 'panel', title: 'feed'}],
    })
    const result = deriveInterfaces(app, {isApp: true})
    expect(result?.some((iface) => 'surface' in iface && iface.surface === 'window')).toBe(false)
  })

  test('orders a panel view ahead of web workers', () => {
    const app = workbenchApp({
      slug: 'my-app',
      views: [{name: 'feed', src: './src/FeedPanel.tsx', surface: 'panel', title: 'feed'}],
      webWorkers: [{name: 'unread', src: './src/worker.ts', title: 'unread', type: 'worker'}],
    })
    expect(deriveInterfaces(app, {isApp: true})).toStrictEqual([
      {
        id: 'my-app-panel-feed',
        metadata: null,
        moduleId: 'views/feed',
        name: 'feed',
        src: './src/FeedPanel.tsx',
        surface: 'panel',
        title: 'feed',
        version: '2',
      },
      {
        id: 'my-app-worker-unread',
        metadata: null,
        moduleId: 'services/unread',
        name: 'unread',
        src: './src/worker.ts',
        title: 'unread',
        type: 'worker',
        version: '1',
      },
    ])
  })

  test('places the window view after web workers', () => {
    const app = workbenchApp({
      entry: './src/App.tsx',
      slug: 'my-app',
      webWorkers: [{name: 'unread', src: './src/worker.ts', title: 'unread', type: 'worker'}],
    })
    expect(deriveInterfaces(app, {isApp: true})).toStrictEqual([
      {
        id: 'my-app-worker-unread',
        metadata: null,
        moduleId: 'services/unread',
        name: 'unread',
        src: './src/worker.ts',
        title: 'unread',
        type: 'worker',
        version: '1',
      },
      {
        id: 'my-app-window-my-app',
        metadata: null,
        moduleId: 'App',
        name: 'my-app',
        src: './src/App.tsx',
        surface: 'window',
        title: 'Test App',
        version: '1',
      },
    ])
  })

  test('derives a unique id when a view and web worker share a name', () => {
    const app = workbenchApp({
      slug: 'my-app',
      views: [{name: 'sync', src: './src/SyncPanel.tsx', surface: 'panel', title: 'sync'}],
      webWorkers: [{name: 'sync', src: './src/sync.ts', title: 'sync', type: 'worker'}],
    })
    const ids = deriveInterfaces(app, {isApp: true})?.map((iface) => iface.id) ?? []
    expect(ids).toStrictEqual(['my-app-panel-sync', 'my-app-worker-sync'])
    expect(new Set(ids).size).toBe(ids.length)
  })

  test('derives interfaces best-effort without validating them', () => {
    // Validation is the caller's job (build/deploy throw, dev logs) — deriving
    // stays pure, so an invalid combination still maps to its records.
    const app = workbenchApp({
      entry: './src/App.tsx',
      views: [{name: 'feed', src: './src/FeedPanel.tsx', surface: 'panel', title: 'feed'}],
    })
    expect(
      deriveInterfaces(app, {isApp: true})?.map((iface) =>
        'surface' in iface ? iface.surface : iface.type,
      ),
    ).toStrictEqual(['panel', 'window'])
  })

  test('does not put the config in the interface set', () => {
    const app = workbenchApp({
      config: {
        appType: 'media-library',
        fields: [{name: 'description', src: './src/description.ts', title: 'Description'}],
      },
      isSingleton: true,
      views: [{name: 'feed', src: './src/FeedPanel.tsx', surface: 'panel', title: 'feed'}],
    })
    // only the panel — the config rides deriveConfigs, not interfaces
    expect(deriveInterfaces(app, {isApp: true})).toStrictEqual([
      {
        id: 'test-app-panel-feed',
        metadata: null,
        moduleId: 'views/feed',
        name: 'feed',
        src: './src/FeedPanel.tsx',
        surface: 'panel',
        title: 'feed',
        version: '2',
      },
    ])
  })

  test('rejects a studio that declares entry', () => {
    const app = workbenchApp({entry: './src/App.tsx'})
    expect(() => deriveInterfaces(app, {isApp: false})).toThrow(
      'App views for studios are not implemented yet',
    )
  })

  test('derives a studio window interface from the generated entry, after its panels/workers', () => {
    const app = workbenchApp({
      views: [{name: 'feed', src: './src/FeedPanel.tsx', surface: 'panel', title: 'feed'}],
    })
    expect(deriveInterfaces(app, {isApp: false})).toStrictEqual([
      {
        id: 'test-app-panel-feed',
        metadata: null,
        moduleId: 'views/feed',
        name: 'feed',
        src: './src/FeedPanel.tsx',
        surface: 'panel',
        title: 'feed',
        version: '2',
      },
      {
        id: 'test-app-window-test-app',
        metadata: null,
        moduleId: 'App',
        name: 'test-app',
        src: './.sanity/federation/remote-entry.jsx',
        surface: 'window',
        title: 'Test App',
        version: '1',
      },
    ])
  })
})

// deriveConfigs reads the config off the CLI config via resolveWorkbenchConfig.
const cfg = (app: unknown) => ({app}) as CliConfig
const mediaLibrary = (fields: {name: string; public?: boolean; src: string; title: string}[]) =>
  cfg(unstable_defineMediaLibrary({fields, organizationId: 'org-1'}))

const dashboard = (src: string) =>
  ({app: defineDashboard({organizationId: 'org-1', src})}) as CliConfig

describe('deriveConfigs', () => {
  test('derives a dashboard configuration entry keyed on a content hash of its src', async () => {
    const [entry] = await deriveConfigs(dashboard('./src/dashboard.ts'))

    expect(entry).toStrictEqual({
      appType: 'dashboard',
      id: expect.stringMatching(/^[0-9a-f]{64}$/),
      moduleName: 'dashboard',
      src: './src/dashboard.ts',
      version: '1',
    })
    expect((await deriveConfigs(dashboard('./src/dashboard.ts')))[0]?.id).toBe(entry?.id)
    expect((await deriveConfigs(dashboard('./src/custom.ts')))[0]?.id).not.toBe(entry?.id)
  })

  test('returns [] for a non-branded app', async () => {
    await expect(deriveConfigs(cfg({title: 'Plain'}))).resolves.toStrictEqual([])
    await expect(deriveConfigs(undefined)).resolves.toStrictEqual([])
  })

  test('[] for an app (not a config), even one with interfaces', async () => {
    await expect(
      deriveConfigs(
        cfg(
          workbenchApp({views: [{name: 'feed', src: './f.tsx', surface: 'panel', title: 'feed'}]}),
        ),
      ),
    ).resolves.toStrictEqual([])
  })

  test('derives a config with no fields — keyed on its appType, not its fields', async () => {
    await expect(deriveConfigs(mediaLibrary([]))).resolves.toStrictEqual([
      {
        appType: 'media-library',
        fields: [],
        id: expect.any(String),
        moduleName: 'media-library',
        version: '1',
      },
    ])
  })

  test('forwards the serializable config on the wire, keying moduleName on the target appType', async () => {
    const config = mediaLibrary([
      {name: 'description', public: true, src: './src/description.ts', title: 'Description'},
      {name: 'language', src: './src/language.ts', title: 'Language'},
    ])
    await expect(deriveConfigs(config)).resolves.toStrictEqual([
      {
        appType: 'media-library',
        fields: [
          {name: 'description', public: true, src: './src/description.ts', title: 'Description'},
          {name: 'language', src: './src/language.ts', title: 'Language'},
        ],
        id: expect.any(String),
        moduleName: 'media-library',
        version: '1',
      },
    ])
  })

  test('id is stable for the same config and changes when the config changes', async () => {
    const config = mediaLibrary([
      {name: 'description', src: './src/description.ts', title: 'Description'},
    ])
    const edited = mediaLibrary([
      {name: 'description', src: './src/description.ts', title: 'Edited'},
    ])
    expect((await deriveConfigs(config))[0]?.id).toBe((await deriveConfigs(config))[0]?.id)
    expect((await deriveConfigs(edited))[0]?.id).not.toBe((await deriveConfigs(config))[0]?.id)
  })

  test("forwards the config's appType discriminator (assigns the singleton, no app id)", async () => {
    const config = mediaLibrary([
      {name: 'description', src: './src/description.ts', title: 'Description'},
    ])
    expect((await deriveConfigs(config))[0]?.appType).toBe('media-library')
  })
})

describe('deriveConfigEntries', () => {
  test('derives a dashboard configuration entry from its src', () => {
    expect(deriveConfigEntries({appType: 'dashboard', src: './src/dashboard.ts'})).toStrictEqual([
      {name: 'dashboard', src: './src/dashboard.ts'},
    ])
  })

  test('projects each field to its name + src, dropping render-only metadata', () => {
    expect(
      deriveConfigEntries({
        appType: 'media-library',
        fields: [
          {name: 'description', public: true, src: './src/description.ts', title: 'Description'},
          {name: 'language', src: './src/language.ts', title: 'Language'},
        ],
      }),
    ).toStrictEqual([
      {name: 'description', src: './src/description.ts'},
      {name: 'language', src: './src/language.ts'},
    ])
  })

  test('an empty field set yields no entries', () => {
    expect(deriveConfigEntries({appType: 'media-library', fields: []})).toStrictEqual([])
  })

  test('throws on an app type it cannot handle', () => {
    expect(() =>
      deriveConfigEntries({appType: 'core-app', fields: []} as unknown as WorkbenchConfigValue),
    ).toThrow(/unknown app type: core-app/)
  })
})
