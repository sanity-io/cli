import {mkdtemp, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {getGlobalCliClient} from '@sanity/cli-core'
import FormData from 'form-data'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {definePanelView, defineWindowView} from '../../../contract.js'
import {defineApplication} from '../../../defineApp.js'
import {type BrettAccess, type BrettWorkspace} from '../../../services/applications.js'
import {createCoreApp, createStudio, deployWorkbenchApp} from '../deployWorkbenchApp.js'

vi.mock(import('@sanity/cli-core'), async (importOriginal) => ({
  ...(await importOriginal()),
  getGlobalCliClient: vi.fn(),
}))

vi.mock('@sanity/cli-core/ux', () => ({
  spinner: () => ({start: () => ({clear: vi.fn(), fail: vi.fn(), succeed: vi.fn()})}),
}))

vi.mock('tar', () => ({c: () => new Response('tar').body}))

const mockClient = {request: vi.fn()}
const app = defineApplication({
  entry: './src/App.tsx',
  organizationId: 'org-1',
  slug: 'drop-desk',
  title: 'Drop Desk',
  webWorkers: [{name: 'unread', src: './src/unread.ts', title: 'unread', type: 'worker'}],
})
const workspaces: BrettWorkspace[] = [
  {
    basePath: '/',
    dataset: 'production',
    name: 'default',
    projectId: 'proj-1',
    schemaDescriptorId: 'desc-1',
    title: 'Default',
  },
]
const access: BrettAccess[] = [{resourceId: 'proj-1.production', resourceType: 'dataset'}]
const icon = {contentType: 'image/png', image: Buffer.from('png bytes')}

const viewsApp = defineApplication({
  entry: './src/App.tsx',
  organizationId: 'org-1',
  slug: 'drop-desk',
  title: 'Drop Desk',
  views: [
    defineWindowView({icon: './inbox.png', name: 'inbox', src: './src/Inbox.tsx', title: 'Inbox'}),
    definePanelView({icon: './feed.png', name: 'feed', src: './src/Feed.tsx', title: 'Feed'}),
  ],
})

/** Deploy `viewsApp` from a project holding its view icons. */
async function deployViews() {
  await writeFile(join(sourceDir, 'inbox.png'), 'inbox bytes')
  await writeFile(join(sourceDir, 'feed.png'), 'feed bytes')

  return deployWorkbenchApp({
    app: viewsApp,
    applicationId: 'app_1',
    isApp: true,
    isAutoUpdating: false,
    mfManifest,
    sourceDir,
    title: 'Drop Desk',
    version: '1.0.0',
    workDir: sourceDir,
  })
}

/** The (name, value) pairs a call appended to its FormData. */
function appendedFields(): Array<[string, unknown]> {
  return appendSpy.mock.calls.map((call: unknown[]) => [call[0], call[1]] as [string, unknown])
}
let appendSpy: ReturnType<typeof vi.spyOn>
const mfManifest = {id: 'drop-desk', metaData: {remoteEntry: {name: 'remoteEntry-abc.js'}}}
let sourceDir: string

beforeEach(async () => {
  vi.mocked(getGlobalCliClient).mockResolvedValue(mockClient as never)
  appendSpy = vi.spyOn(FormData.prototype, 'append')
  sourceDir = await mkdtemp(join(tmpdir(), 'deploy-'))
})

afterEach(async () => {
  vi.clearAllMocks()
  vi.restoreAllMocks()
  await rm(sourceDir, {force: true, recursive: true})
})

describe('createCoreApp', () => {
  test('creates a coreApp at the given slug as JSON, carrying no deployment', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'app_new'})

    expect(
      await createCoreApp({organizationId: 'org-1', slug: 'abc123', title: 'Drop Desk'}),
    ).toMatchObject({application: {id: 'app_new'}})
    // A record-only create is a plain JSON POST (no multipart, no tarball).
    expect(mockClient.request).toHaveBeenCalledWith({
      body: {organizationId: 'org-1', slug: 'abc123', title: 'Drop Desk', type: 'coreApp'},
      method: 'POST',
      url: '/applications',
    })
  })

  test('forwards name (the identity) in the create body', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'app_new'})

    await createCoreApp({
      name: 'drop-desk',
      organizationId: 'org-1',
      slug: 'drop-desk-host',
      title: 'Drop Desk',
    })

    expect(mockClient.request.mock.calls[0][0].body).toMatchObject({name: 'drop-desk'})
  })

  test('forwards isSingleton in the create body', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'app_new'})

    await createCoreApp({
      isSingleton: true,
      organizationId: 'org-1',
      slug: 'media-library',
      title: 'Media Library',
    })

    expect(mockClient.request.mock.calls[0][0].body).toMatchObject({isSingleton: true})
  })

  test('forwards visibility as a create-time field', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'app_new'})

    await createCoreApp({
      organizationId: 'org-1',
      slug: 'abc123',
      title: 'Drop Desk',
      visibility: 'unlisted',
    })

    expect(mockClient.request.mock.calls[0][0].body).toMatchObject({visibility: 'unlisted'})
  })

  test('rollback deletes the record it just created', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'app_new'}).mockResolvedValueOnce(undefined)

    const {rollback} = await createCoreApp({
      organizationId: 'org-1',
      slug: 'abc123',
      title: 'Drop Desk',
    })
    await rollback()

    expect(mockClient.request).toHaveBeenLastCalledWith({
      method: 'DELETE',
      url: '/applications/app_new',
    })
  })
})

describe('createStudio', () => {
  test('creates a studio at the given slug and returns the record', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'studio_new'})

    expect(
      await createStudio({
        organizationId: 'org-1',
        projectId: 'proj-1',
        slug: 'my-studio',
        title: 'My Studio',
      }),
    ).toMatchObject({application: {id: 'studio_new'}})
    expect(mockClient.request).toHaveBeenCalledWith({
      body: {
        config: {studio: {projectId: 'proj-1'}},
        organizationId: 'org-1',
        slug: 'my-studio',
        title: 'My Studio',
        type: 'studio',
      },
      method: 'POST',
      url: '/applications',
    })
  })

  test('forwards visibility as a create-time field', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'studio_new'})

    await createStudio({
      organizationId: 'org-1',
      projectId: 'proj-1',
      slug: 'my-studio',
      title: 'My Studio',
      visibility: 'unlisted',
    })

    expect(mockClient.request.mock.calls[0][0].body).toMatchObject({visibility: 'unlisted'})
  })

  test('omits visibility when none is declared', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'studio_new'})

    await createStudio({
      organizationId: 'org-1',
      projectId: 'proj-1',
      slug: 'my-studio',
      title: 'My Studio',
    })

    expect(mockClient.request.mock.calls[0][0].body).not.toHaveProperty('visibility')
  })

  test('registers the external origin it is served from', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'studio_new'})

    await createStudio({
      externalUrl: 'https://studio.example.com',
      organizationId: 'org-1',
      projectId: 'proj-1',
      slug: 'my-studio',
      title: 'My Studio',
    })

    expect(mockClient.request.mock.calls[0][0].body).toMatchObject({
      externalUrl: 'https://studio.example.com',
    })
  })
})

describe('deployWorkbenchApp', () => {
  test('POSTs a deployment (interfaces + tarball) to the application', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'dep_1'}).mockResolvedValueOnce(undefined)

    await deployWorkbenchApp({
      app,
      applicationId: 'app_1',
      isApp: true,
      isAutoUpdating: false,
      mfManifest,
      sourceDir,
      title: 'Drop Desk',
      version: '1.0.0',
      workDir: sourceDir,
    })

    expect(mockClient.request.mock.calls[0][0]).toMatchObject({
      method: 'POST',
      url: '/applications/app_1/deployments',
    })
    const fields = appendedFields()
    expect(fields).toContainEqual(['version', '1.0.0'])
    // The app's interfaces, each with its own contract version and stripped of
    // what Brett owns: the local id and `src`. The app view titles itself after the app.
    expect(JSON.parse(String(fields.find(([name]) => name === 'interfaces')?.[1]))).toEqual([
      {
        metadata: null,
        moduleId: 'services/unread',
        name: 'unread',
        title: 'unread',
        type: 'worker',
        version: '1',
      },
      {
        metadata: null,
        moduleId: 'App',
        name: 'drop-desk',
        title: 'Drop Desk',
        type: 'app',
        version: '1',
      },
    ])
    expect(JSON.parse(String(fields.find(([name]) => name === 'mfManifest')?.[1]))).toEqual(
      mfManifest,
    )
    // The server requires every field part to precede the tarball.
    expect(fields.at(-1)?.[0]).toBe('tarball')
  })

  test('sends a tile interface carrying its size + order as metadata', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'dep_1'}).mockResolvedValueOnce(undefined)

    const tileApp = defineApplication({
      entry: './src/App.tsx',
      organizationId: 'org-1',
      slug: 'drop-desk',
      title: 'Drop Desk',
      views: [
        {
          name: 'agent',
          order: 100,
          size: 'large',
          src: './src/tile.tsx',
          surface: 'tile',
          title: 'Agent',
        },
      ],
    })

    await deployWorkbenchApp({
      app: tileApp,
      applicationId: 'app_1',
      isApp: true,
      isAutoUpdating: false,
      mfManifest,
      sourceDir,
      title: 'Drop Desk',
      version: '1.0.0',
      workDir: sourceDir,
    })

    const fields = appendedFields()
    const interfaces = JSON.parse(String(fields.find(([name]) => name === 'interfaces')?.[1]))
    // Brett owns `id`/`src`, so they're stripped; `size`/`order` ride as metadata.
    expect(interfaces).toContainEqual({
      metadata: {order: 100, size: 'large'},
      moduleId: 'views/agent',
      name: 'agent',
      title: 'Agent',
      type: 'tile',
      version: '2',
    })
  })

  test('sends entry, panel, and window views with inherited placement metadata', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'dep_1'}).mockResolvedValueOnce(undefined)

    const placedApp = defineApplication({
      dock: {group: 'applications', order: 100},
      entry: './src/App.tsx',
      organizationId: 'org-1',
      slug: 'drop-desk',
      title: 'Drop Desk',
      views: [
        definePanelView({
          dock: {order: 20},
          name: 'feed',
          src: './src/Feed.tsx',
          title: 'Feed',
        }),
        defineWindowView({
          dock: {group: 'system'},
          name: 'settings',
          src: './src/Settings.tsx',
          title: 'Settings',
        }),
      ],
    })

    await deployWorkbenchApp({
      app: placedApp,
      applicationId: 'app_1',
      isApp: true,
      isAutoUpdating: false,
      mfManifest,
      sourceDir,
      title: 'Drop Desk',
      version: '1.0.0',
      workDir: sourceDir,
    })

    const fields = appendedFields()
    expect(JSON.parse(String(fields.find(([name]) => name === 'interfaces')?.[1]))).toEqual([
      {
        metadata: {dock: {order: 20}},
        moduleId: 'views/feed',
        name: 'feed',
        title: 'Feed',
        type: 'panel',
        version: '2',
      },
      {
        metadata: {dock: {group: 'system', order: 100}},
        moduleId: 'App',
        name: 'settings',
        title: 'Settings',
        type: 'app',
        version: '1',
      },
      {
        metadata: {dock: {group: 'applications', order: 100}},
        moduleId: 'App',
        name: 'drop-desk',
        title: 'Drop Desk',
        type: 'app',
        version: '1',
      },
    ])
  })

  test('sends workspaces for a studio deployment', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'dep_1'}).mockResolvedValueOnce(undefined)

    await deployWorkbenchApp({
      app: {...app, entry: undefined},
      applicationId: 'studio_1',
      isApp: false,
      isAutoUpdating: false,
      mfManifest,
      sourceDir,
      title: 'My Studio',
      version: '3.0.0',
      workDir: sourceDir,
      workspaces,
    })

    expect(appendedFields()).toContainEqual(['workspaces', JSON.stringify(workspaces)])
  })

  test('forwards access to the deployment when provided', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'dep_1'}).mockResolvedValueOnce(undefined)

    await deployWorkbenchApp({
      access,
      app: {...app, entry: undefined},
      applicationId: 'studio_1',
      isApp: false,
      isAutoUpdating: false,
      mfManifest,
      sourceDir,
      title: 'My Studio',
      version: '3.0.0',
      workDir: sourceDir,
      workspaces,
    })

    expect(appendedFields()).toContainEqual(['access', JSON.stringify(access)])
  })

  test('syncs the title, then uploads the icon, after shipping the deployment', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'dep_1'}).mockResolvedValueOnce(undefined)

    await deployWorkbenchApp({
      app,
      applicationId: 'app_1',
      icon,
      isApp: true,
      isAutoUpdating: false,
      mfManifest,
      sourceDir,
      title: 'Drop Desk',
      version: '1.0.0',
      workDir: sourceDir,
    })

    expect(mockClient.request.mock.calls.slice(1).map(([request]) => request)).toEqual([
      {body: {title: 'Drop Desk'}, method: 'PATCH', url: '/applications/app_1'},
      {
        body: icon.image,
        headers: {'Content-Type': 'image/png'},
        method: 'PUT',
        url: '/applications/app_1/icon',
      },
    ])
  })

  test('removes the icon when none is declared', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'dep_1'}).mockResolvedValueOnce(undefined)

    await deployWorkbenchApp({
      app,
      applicationId: 'app_1',
      isApp: true,
      isAutoUpdating: false,
      mfManifest,
      sourceDir,
      title: 'Drop Desk',
      version: '1.0.0',
      workDir: sourceDir,
    })

    expect(mockClient.request.mock.calls.slice(1).map(([request]) => request)).toEqual([
      {body: {title: 'Drop Desk'}, method: 'PATCH', url: '/applications/app_1'},
      {method: 'DELETE', url: '/applications/app_1/icon'},
    ])
  })

  test('leaves a failure to remove the icon untouched, since no image was sent', async () => {
    const notFound = Object.assign(new Error('Not Found'), {statusCode: 404})
    mockClient.request
      .mockResolvedValueOnce({id: 'dep_1'})
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(notFound)

    await expect(
      deployWorkbenchApp({
        app,
        applicationId: 'app_1',
        isApp: true,
        isAutoUpdating: false,
        mfManifest,
        sourceDir,
        title: 'Drop Desk',
        version: '1.0.0',
        workDir: sourceDir,
      }),
    ).rejects.toBe(notFound)
  })

  test('names the server reason when the icon is rejected', async () => {
    mockClient.request
      .mockResolvedValueOnce({id: 'dep_1'})
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(
        Object.assign(new Error('Unsupported image format'), {statusCode: 415}),
      )

    await expect(
      deployWorkbenchApp({
        app,
        applicationId: 'app_1',
        icon,
        isApp: true,
        isAutoUpdating: false,
        mfManifest,
        sourceDir,
        title: 'Drop Desk',
        version: '1.0.0',
        workDir: sourceDir,
      }),
    ).rejects.toThrow(
      "The app icon was rejected: Unsupported image format. The deployment is live with the application's previous icon. Change `app.icon` in sanity.cli.ts and deploy again.",
    )
  })

  test("uploads each view icon to the deployment's interface of the same type and name, not in the payload", async () => {
    // Brett answers with the interfaces it was sent, each given an id.
    mockClient.request.mockImplementationOnce(async () => ({
      id: 'dep_1',
      interfaces: (
        JSON.parse(appendedFields().find(([name]) => name === 'interfaces')![1] as string) as {
          name: string
          type: string
        }[]
      ).map((iface) => ({...iface, id: `if_${iface.type}_${iface.name}`})),
    }))

    await deployViews()

    expect(appendedFields().find(([name]) => name === 'interfaces')![1]).not.toContain('.png')
    expect(
      mockClient.request.mock.calls
        .map(([request]) => request)
        .filter(({url}) => url.includes('/interfaces/'))
        .map(({body, url}) => [url, body.toString()]),
    ).toEqual([
      ['/applications/app_1/interfaces/if_app_inbox/icon', 'inbox bytes'],
      ['/applications/app_1/interfaces/if_panel_feed/icon', 'feed bytes'],
    ])
  })

  test('names the view, and that the deployment is live, when it has no interface for an icon', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'dep_1', interfaces: []})

    await expect(deployViews()).rejects.toThrow(
      'The deployment is live, but has no app interface named "inbox" to set its icon on.',
    )
  })

  test('names the view and the server reason when a view icon is rejected', async () => {
    mockClient.request
      .mockResolvedValueOnce({
        id: 'dep_1',
        interfaces: [{id: 'if_1', name: 'inbox', type: 'app'}],
      })
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(
        Object.assign(new Error('Unsupported image format'), {statusCode: 415}),
      )

    await expect(deployViews()).rejects.toThrow(
      'The icon of view "inbox" was rejected: Unsupported image format. The deployment is live without it. Change the view\'s `icon` in sanity.cli.ts and deploy again.',
    )
  })

  test('fails before deploying when a view icon cannot be read', async () => {
    await writeFile(join(sourceDir, 'feed.png'), 'feed bytes')

    await expect(
      deployWorkbenchApp({
        app: viewsApp,
        applicationId: 'app_1',
        isApp: true,
        isAutoUpdating: false,
        mfManifest,
        sourceDir,
        title: 'Drop Desk',
        version: '1.0.0',
        workDir: sourceDir,
      }),
    ).rejects.toThrow('Can\'t use icon "./inbox.png"')
    expect(mockClient.request).not.toHaveBeenCalled()
  })

  test('syncs visibility on redeploy when declared', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'dep_1'}).mockResolvedValueOnce(undefined)

    await deployWorkbenchApp({
      app,
      applicationId: 'app_1',
      isApp: true,
      isAutoUpdating: false,
      mfManifest,
      sourceDir,
      title: 'Drop Desk',
      version: '1.0.0',
      visibility: 'unlisted',
      workDir: sourceDir,
    })

    expect(mockClient.request.mock.calls[1][0]).toEqual({
      body: {title: 'Drop Desk', visibility: 'unlisted'},
      method: 'PATCH',
      url: '/applications/app_1',
    })
  })

  test('syncs the configured slug on redeploy, so renaming it in config takes effect', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'dep_1'}).mockResolvedValueOnce(undefined)

    await deployWorkbenchApp({
      app,
      applicationId: 'app_1',
      isApp: true,
      isAutoUpdating: false,
      mfManifest,
      slug: 'media',
      sourceDir,
      title: 'Drop Desk',
      version: '1.0.0',
      workDir: sourceDir,
    })

    expect(mockClient.request.mock.calls[1][0]).toEqual({
      body: {slug: 'media', title: 'Drop Desk'},
      method: 'PATCH',
      url: '/applications/app_1',
    })
  })

  test('omits the slug when none is passed', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'dep_1'}).mockResolvedValueOnce(undefined)

    await deployWorkbenchApp({
      app,
      applicationId: 'app_1',
      isApp: true,
      isAutoUpdating: false,
      mfManifest,
      sourceDir,
      title: 'Drop Desk',
      version: '1.0.0',
      workDir: sourceDir,
    })

    expect(mockClient.request.mock.calls[1][0].body).not.toHaveProperty('slug')
  })

  test('names the slug and the server reason when the slug is rejected', async () => {
    mockClient.request
      .mockResolvedValueOnce({id: 'dep_1'})
      .mockRejectedValueOnce(
        Object.assign(new Error('Slug "media" is already in use'), {statusCode: 409}),
      )

    await expect(
      deployWorkbenchApp({
        app,
        applicationId: 'app_1',
        isApp: true,
        isAutoUpdating: false,
        mfManifest,
        slug: 'media',
        sourceDir,
        title: 'Drop Desk',
        version: '1.0.0',
        workDir: sourceDir,
      }),
    ).rejects.toThrow(
      'Slug "media" was rejected: Slug "media" is already in use. The deployment is live at the application\'s previous slug — change `app.slug` in sanity.cli.ts and deploy again.',
    )
  })

  test('leaves a non-rejection failure of the metadata sync untouched', async () => {
    mockClient.request
      .mockResolvedValueOnce({id: 'dep_1'})
      .mockRejectedValueOnce(Object.assign(new Error('Internal server error'), {statusCode: 500}))

    await expect(
      deployWorkbenchApp({
        app,
        applicationId: 'app_1',
        isApp: true,
        isAutoUpdating: false,
        mfManifest,
        slug: 'media',
        sourceDir,
        title: 'Drop Desk',
        version: '1.0.0',
        workDir: sourceDir,
      }),
    ).rejects.toThrow('Internal server error')
  })

  test('fires onDeployed before syncing metadata, so a failed sync cannot roll back', async () => {
    mockClient.request
      .mockResolvedValueOnce({id: 'dep_1'})
      .mockRejectedValueOnce(new Error('patch failed'))
    const onDeployed = vi.fn(() => {
      // The metadata PATCH must not have run yet when the app is declared live.
      expect(mockClient.request).toHaveBeenCalledTimes(1)
    })

    await expect(
      deployWorkbenchApp({
        app,
        applicationId: 'app_1',
        isApp: true,
        isAutoUpdating: false,
        mfManifest,
        onDeployed,
        sourceDir,
        title: 'Drop Desk',
        version: '1.0.0',
        workDir: sourceDir,
      }),
    ).rejects.toThrow('patch failed')

    expect(onDeployed).toHaveBeenCalledTimes(1)
  })

  test('does not fire onDeployed when the deployment fails', async () => {
    mockClient.request.mockRejectedValueOnce(new Error('deploy failed'))
    const onDeployed = vi.fn()

    await expect(
      deployWorkbenchApp({
        app,
        applicationId: 'app_1',
        isApp: true,
        isAutoUpdating: false,
        mfManifest,
        onDeployed,
        sourceDir,
        title: 'Drop Desk',
        version: '1.0.0',
        workDir: sourceDir,
      }),
    ).rejects.toThrow('deploy failed')

    expect(onDeployed).not.toHaveBeenCalled()
  })

  test('sends the manifest and no tarball for an externally hosted build', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'dep_1'}).mockResolvedValueOnce(undefined)

    await deployWorkbenchApp({
      app: {...app, entry: undefined},
      applicationId: 'studio_1',
      isApp: false,
      isAutoUpdating: false,
      isExternal: true,
      mfManifest,
      sourceDir,
      title: 'My Studio',
      version: '3.0.0',
      workDir: sourceDir,
      workspaces,
    })

    const fields = appendedFields()
    expect(JSON.parse(String(fields.find(([name]) => name === 'mfManifest')?.[1]))).toEqual(
      mfManifest,
    )
    expect(fields.map(([name]) => name)).toContain('interfaces')
    expect(fields.map(([name]) => name)).not.toContain('tarball')
  })

  test('sends the slug before the tarball when the deploy moves the application to Sanity hosting', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'dep_1'}).mockResolvedValueOnce(undefined)

    await deployWorkbenchApp({
      app,
      applicationId: 'app_1',
      isApp: true,
      isAutoUpdating: false,
      mfManifest,
      moveToSanityHosting: true,
      slug: 'drop-desk',
      sourceDir,
      title: 'Drop Desk',
      version: '1.0.0',
      workDir: sourceDir,
    })

    const names = appendedFields().map(([name]) => name)
    expect(appendedFields()).toContainEqual(['slug', 'drop-desk'])
    expect(names.indexOf('slug')).toBeLessThan(names.indexOf('tarball'))
  })

  test('keeps the slug out of a deployment that does not move the application', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'dep_1'}).mockResolvedValueOnce(undefined)

    await deployWorkbenchApp({
      app,
      applicationId: 'app_1',
      isApp: true,
      isAutoUpdating: false,
      mfManifest,
      slug: 'drop-desk',
      sourceDir,
      title: 'Drop Desk',
      version: '1.0.0',
      workDir: sourceDir,
    })

    const names = appendedFields().map(([name]) => name)
    expect(names).toContain('tarball')
    expect(names).not.toContain('slug')
  })
})
