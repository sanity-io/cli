import {fileURLToPath} from 'node:url'

import {type CliConfig, type Output, subdebug} from '@sanity/cli-core'
import {isStaging} from '@sanity/cli-core/util'
import viteReact from '@vitejs/plugin-react'
import {createServer, type InlineConfig, type Plugin, type ViteDevServer} from 'vite'
import {z} from 'zod/mini'

import {isWorkbenchApp, isWorkbenchConfig} from '../../defineApp.js'
import {getDeployedRemoteUrl} from '../../deployedRemoteUrl.js'
import {createExposesTracker} from './exposesSetId.js'
import {fetchStartupAssets} from './fetchStartupAssets.js'
import {
  acquireWorkbenchLock,
  type DevServerManifest,
  getRegisteredServers,
  isConfigOnlyServer,
  waitForWorkbenchLock,
  watchRegistry,
} from './registry.js'
import {toWireInterface} from './toWireInterface.js'
import {writeWorkbenchRuntime} from './writeWorkbenchRuntime.js'

const devDebug = subdebug('dev')
const renderDashboardEntry = '@sanity/workbench-cli/_internal_render'
const renderDashboardPath = fileURLToPath(
  new URL('../../_exports/_internal_render.js', import.meta.url),
)

const noop = async () => {}

// Every server is a local app except a config-only one — a config
// with no interfaces (the media library). A server with both lands in both channels.
const toApplicationsPayload = (servers: DevServerManifest[]) => ({
  applications: servers
    .filter((server) => !isConfigOnlyServer(server))
    .map(
      ({
        applicationId,
        host,
        https,
        id,
        interfaces,
        manifest,
        name,
        organizationId,
        port,
        projectId,
        reference,
        slug,
        type,
        visibility,
      }) => ({
        applicationId,
        host,
        https,
        id,
        // Views cross to the remote keyed on `type`, never the internal `surface`.
        interfaces: interfaces?.map((iface) => toWireInterface(iface)),
        manifest,
        name,
        port,
        projectId,
        reference,
        type,
        ...(organizationId && slug && visibility ? {organizationId, slug, visibility} : {}),
      }),
    ),
  configs: servers.flatMap(({configs, host, https, port}) =>
    // The registry stores the config flat; the workbench wire shape nests the
    // type-specific payload (`fields` for a media library) under `config`, keyed
    // by the `appType` discriminator.
    (configs ?? []).map(({appType, id, moduleName, version, ...config}) => ({
      appType,
      config,
      id,
      moduleName,
      remoteURL: `${https ? 'https' : 'http'}://${host}:${port}`,
      version,
    })),
  ),
})

/**
 * Bridge the dev-server registry into a workbench Vite server's HMR channel so
 * the page tracks apps as they come and go. A changed interface set means a
 * rebuilt remote — full-reload to drop the stale remote-entry; otherwise
 * rebroadcast for a soft reconcile. Returns a detach fn.
 */
function attachViteDevServerBridge(server: ViteDevServer, organizationId?: string): () => void {
  const ownServers = (servers: DevServerManifest[]) =>
    organizationId ? servers.filter((entry) => entry.organizationId === organizationId) : servers

  server.ws.on('sanity:workbench:get-local-applications', (_, client) => {
    client.send(
      'sanity:workbench:local-applications',
      toApplicationsPayload(ownServers(getRegisteredServers())),
    )
  })

  const setTracker = createExposesTracker()
  const registryWatcher = watchRegistry((allServers) => {
    const servers = ownServers(allServers)
    if (setTracker.hasChanged(servers)) {
      server.ws.send({type: 'full-reload'})
      return
    }
    server.ws.send('sanity:workbench:local-applications', toApplicationsPayload(servers))
  })

  return () => registryWatcher.close()
}

/**
 * Bridge the registry into the workbench remote's HMR channel. The remote never
 * claims the workbench lock: a held lock tells the next `sanity dev` a shell is
 * running, and the remote only renders inside that shell.
 */
export function startWorkbenchRemoteCoordinator(options: {server: ViteDevServer}): {
  close: () => Promise<void>
} {
  const detachBridge = attachViteDevServerBridge(options.server)

  return {
    close: async () => detachBridge(),
  }
}

interface WorkbenchDevServerResult {
  close: () => Promise<void>
  httpHost: string | undefined
  workbenchAvailable: boolean
  workbenchPort: number
}

export interface StartWorkbenchOptions {
  /** Dependency-cache dir for the workbench Vite server, kept apart from the user's own. */
  cacheDir: string
  cliConfig: CliConfig
  httpHost: string | undefined
  httpPort: number
  output: Output
  /** Wrap the workbench in React StrictMode; the CLI resolves it (unset collapses to `false`). */
  reactStrictMode: boolean
  workDir: string
}

export async function startWorkbenchDevServer(
  options: StartWorkbenchOptions,
): Promise<WorkbenchDevServerResult> {
  const {
    cacheDir,
    cliConfig,
    httpHost,
    httpPort: workbenchPort,
    output,
    reactStrictMode,
    workDir,
  } = options

  // Workbench is opted into by a `defineApplication` app or a config-only
  // `unstable_defineMediaLibrary` config — the latter still needs the shell to
  // render it.
  if (!isWorkbenchApp(cliConfig?.app) && !isWorkbenchConfig(cliConfig?.app)) {
    devDebug('Not a workbench app or config, skipping workbench dev server')
    return {close: noop, httpHost, workbenchAvailable: false, workbenchPort}
  }

  const organizationId = resolveOrganizationId(cliConfig)

  // Acquire an exclusive lock — only one workbench per organization.
  // Uses O_EXCL which is atomic at the OS level, preventing races when
  // multiple `sanity dev` processes start simultaneously (e.g. via turbo).
  const workbenchLock = acquireWorkbenchLock({
    host: httpHost || 'localhost',
    organizationId,
    port: workbenchPort,
  })
  if (!workbenchLock) {
    const existing = await waitForWorkbenchLock(organizationId)
    devDebug(
      'Workbench already running at pid %d on port %d, skipping',
      existing?.pid,
      existing?.port,
    )
    return {
      close: noop,
      httpHost: existing?.host ?? httpHost,
      workbenchAvailable: true,
      workbenchPort: existing?.port ?? workbenchPort,
    }
  }

  // The lock is already held; an exception here (runtime-file write failure,
  // invalid remote URL) would otherwise leak it until the next acquire prunes
  // the stale PID.
  let result: Awaited<ReturnType<typeof createWorkbenchViteServer>>
  try {
    result = await createWorkbenchViteServer({
      cacheDir,
      httpHost,
      organizationId,
      output,
      reactStrictMode,
      workbenchPort,
      workDir,
    })
  } catch (err) {
    workbenchLock.release()
    throw err
  }

  if (!result) {
    workbenchLock.release()
    return {close: noop, httpHost, workbenchAvailable: false, workbenchPort}
  }

  const {actualPort, close} = result
  workbenchLock.updatePort(actualPort)

  return {
    close: async () => {
      workbenchLock.release()
      await close()
    },
    httpHost,
    workbenchAvailable: true,
    workbenchPort: actualPort,
  }
}

interface CreateWorkbenchViteServerOptions {
  cacheDir: string
  httpHost: string | undefined
  organizationId: string
  output: Output
  reactStrictMode: boolean
  workbenchPort: number
  workDir: string
}

interface CreateWorkbenchViteServerResult {
  actualPort: number
  close: () => Promise<void>
}

async function createWorkbenchViteServer(
  options: CreateWorkbenchViteServerOptions,
): Promise<CreateWorkbenchViteServerResult | undefined> {
  const {cacheDir, httpHost, organizationId, output, reactStrictMode, workbenchPort, workDir} =
    options

  const remoteUrl = parseRemoteUrl(process.env.SANITY_INTERNAL_WORKBENCH_REMOTE_URL)

  const hintedRemoteUrl = remoteUrl ?? getDeployedRemoteUrl(isStaging())

  devDebug('Writing workbench runtime files')
  const root = await writeWorkbenchRuntime({
    cwd: workDir,
    organizationId,
    reactStrictMode,
    remoteUrl: hintedRemoteUrl,
  })

  const viteConfig: InlineConfig = {
    // Custom cache directory so sanity's vite cache doesn't conflict with local vite projects
    cacheDir,
    configFile: false,
    define: {
      __SANITY_STAGING__: isStaging(),
      'import.meta.env.SANITY_INTERNAL_WORKBENCH_REMOTE_URL': JSON.stringify(remoteUrl),
    },
    logLevel: 'warn',
    mode: 'development',
    optimizeDeps: {
      // Keep this entry out of pre-bundling so Vite injects its HMR context.
      exclude: [renderDashboardEntry],
    },
    // viteReact looks inert here — it transforms none of the host's own modules —
    // but it's load-bearing for the remotes. It serves the Fast Refresh runtime at
    // /@react-refresh and injects the preamble that defines window.$RefreshReg$. The
    // federated remotes loaded into this page are react-refresh transformed, so
    // without the preamble they throw "can't detect preamble", and without the
    // runtime their /@react-refresh import (wired by @module-federation/vite's
    // remoteHmr) fails. Dropping it as dead code broke every panel; see #1262.
    plugins: [
      viteReact(),
      ...(remoteUrl
        ? [remoteManifestPreloadHeaderPlugin(remoteUrl)]
        : [startupAssetsPreloadPlugin(hintedRemoteUrl)]),
    ],
    resolve: {
      // The generated Vite root cannot reliably resolve this package.
      alias: {[renderDashboardEntry]: renderDashboardPath},
      dedupe: ['react', 'react-dom'],
    },
    root,
    server: {
      host: httpHost,
      port: workbenchPort,
      strictPort: false,
      warmup: {
        clientFiles: ['./workbench.js'],
      },
    },
  }

  devDebug('Creating workbench vite server')
  const server = await createServer(viteConfig)
  try {
    await server.listen()
  } catch (err) {
    await server.close()
    output.warn(
      `Dashboard dev server failed to start: ${err instanceof Error ? err.message : String(err)}`,
    )
    return undefined
  }

  // Vite may have picked a different port if the desired one was occupied
  const addr = server.httpServer?.address()
  const actualPort = typeof addr === 'object' && addr ? addr.port : workbenchPort

  // Fire-and-forget: warm the workbench remote's Vite transform pipeline so
  // the first browser request hits a pre-populated module graph.
  if (remoteUrl) {
    fetch(remoteUrl)
      .then((r) => r.body?.cancel())
      .catch(() => {})
    devDebug('Warming workbench remote at %s', remoteUrl)
  }

  const detachBridge = attachViteDevServerBridge(server, organizationId)

  return {
    actualPort,
    close: async () => {
      detachBridge()
      await server.close()
    },
  }
}

// Workbench is opted into via `defineApplication`, which carries the
// organization ID. Deliberately no fallback (e.g. resolving it from the
// configured project): the lookup would need an authenticated user and an
// API round-trip on every startup for something the opt-in already declares.
const resolveOrganizationId = (cliConfig: CliConfig): string => {
  if (cliConfig.app?.organizationId) {
    return cliConfig.app.organizationId
  }

  throw new Error(
    'The Dashboard requires an organization ID. Pass "organizationId" to defineApplication() in sanity.cli.ts.',
  )
}

// Restricts protocol to http(s) so the URL is safe to interpolate into HTML
// attributes and Link headers downstream.
const remoteUrlSchema = z.url({normalize: true, protocol: /^https?$/})

function parseRemoteUrl(value: string | undefined): string | undefined {
  if (!value) return undefined

  const result = remoteUrlSchema.safeParse(value)

  if (!result.success) {
    throw new Error(
      `Invalid SANITY_INTERNAL_WORKBENCH_REMOTE_URL: ${value} (must be an http(s) URL)`,
    )
  }

  return result.data
}

/**
 * Sets a `Link: <remoteUrl>; rel=preload; as=fetch; crossorigin` response header
 * on the index document so the browser can start fetching the Module Federation
 * manifest as soon as response headers arrive — before HTML parsing reaches the
 * in-head preconnect hint. `as=fetch` matches how the federation runtime later
 * retrieves the JSON manifest, allowing the preload entry to satisfy that fetch.
 */
function remoteManifestPreloadHeaderPlugin(remoteUrl: string): Plugin {
  return {
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = (req.url || '/').split('?')[0]
        if (pathname === '/' || pathname === '/index.html') {
          res.setHeader('Link', `<${remoteUrl}>; rel=preload; as=fetch; crossorigin`)
        }
        next()
      })
    },
    name: 'sanity:workbench-remote-preload-header',
  }
}

const startupAssetsTtlMs = 60_000

/**
 * Adds `modulepreload` links for the deployed Dashboard's startup files to the
 * index document, so the browser downloads them in parallel with the manifest
 * instead of discovering them one step at a time. The list is read per request
 * (cached for `startupAssetsTtlMs`), so it follows a Dashboard deploy while the
 * dev server keeps running.
 */
function startupAssetsPreloadPlugin(manifestUrl: string): Plugin {
  let cache: {assets: ReturnType<typeof fetchStartupAssets>; at: number} | undefined

  return {
    apply: 'serve',
    name: 'sanity:workbench-startup-assets-preload',
    async transformIndexHtml() {
      if (!cache || Date.now() - cache.at > startupAssetsTtlMs) {
        cache = {assets: fetchStartupAssets(manifestUrl), at: Date.now()}
      }

      const assets = await cache.assets

      return [
        ...(assets?.js ?? []).map((href) => ({
          attrs: {href, rel: 'modulepreload'},
          injectTo: 'head' as const,
          tag: 'link',
        })),
        ...(assets?.css ?? []).map((href) => ({
          attrs: {as: 'style', crossorigin: '', href, rel: 'preload'},
          injectTo: 'head' as const,
          tag: 'link',
        })),
      ]
    },
  }
}
