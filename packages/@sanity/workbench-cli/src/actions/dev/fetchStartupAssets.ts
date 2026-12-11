import {subdebug} from '@sanity/cli-core'

const devDebug = subdebug('dev')

/** The Dashboard module the CLI's runtime loads, as named in the manifest's `exposes`. */
const exposeName = 'App'

interface FileList {
  async?: string[]
  sync?: string[]
}

interface Assets {
  css?: FileList
  js?: FileList
}

interface Manifest {
  exposes: {assets?: Assets; name: string}[]
  metaData: {publicPath?: string; remoteEntry: {name: string; path: string}}
  shared: {assets?: Assets}[]
}

export interface StartupAssets {
  css: string[]
  js: string[]
}

/**
 * The files the browser downloads before the Dashboard renders: the remote
 * entry, the exposed module's static chunks and the shared dependencies. The
 * browser finds these one step at a time, so listing them in the HTML lets it
 * download them in parallel with the manifest.
 *
 * Returns nothing when the manifest can't be read: a dev remote's manifest has
 * no chunk list, and a slow or failing host must not delay `sanity dev`.
 */
export async function fetchStartupAssets(manifestUrl: string): Promise<StartupAssets | undefined> {
  try {
    const response = await fetch(manifestUrl, {signal: AbortSignal.timeout(3000)})
    if (!response.ok) return undefined

    const manifest: Manifest = await response.json()
    const expose = manifest.exposes.find((item) => item.name === exposeName)
    if (!expose) return undefined

    const {publicPath, remoteEntry} = manifest.metaData
    // `auto` resolves relative to the manifest, as the federation runtime does.
    const base = new URL(publicPath && publicPath !== 'auto' ? publicPath : '.', manifestUrl)
    const resolve = (files: string[]) => files.map((file) => new URL(file, base).href)
    // The exposed module's lazy chunks (routes, icons) load on demand, so only its static ones count.
    const shared = manifest.shared.map((item) => item.assets)

    return {
      css: [
        ...new Set(
          resolve([expose.assets, ...shared].flatMap((assets) => assets?.css?.sync ?? [])),
        ),
      ],
      js: [
        ...new Set(
          resolve([
            `${remoteEntry.path}${remoteEntry.name}`,
            ...(expose.assets?.js?.sync ?? []),
            ...shared.flatMap((assets) => [
              ...(assets?.js?.sync ?? []),
              ...(assets?.js?.async ?? []),
            ]),
          ]),
        ),
      ],
    }
  } catch (error) {
    devDebug('Could not read the Dashboard manifest for startup hints: %s', error)
    return undefined
  }
}
