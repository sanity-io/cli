// Bundles `sanity init` from @sanity/cli into dist/, so create-sanity runs it
// without installing the full CLI.
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

import {defineConfig, normalizePath, type Plugin} from 'vite'
import {viteStaticCopy} from 'vite-plugin-static-copy'

const cli = (path: string) =>
  fileURLToPath(new URL(path, import.meta.resolve('@sanity/cli/package.json')))
const cliVersion: string = JSON.parse(readFileSync(cli('package.json'), 'utf8')).version

/**
 * Leaves imports of `packages` out of the bundle when they resolve to the copy
 * create-sanity installs, so the bundle shares it instead of inlining another.
 * Imports that resolve to another version (such as get-it 8 from
 * get-latest-version) are still bundled.
 */
function shareInstalled(packages: string[]): Plugin {
  const self = fileURLToPath(new URL('package.json', import.meta.url))
  return {
    enforce: 'pre',
    name: 'create-sanity:share-installed',
    async resolveId(source, importer, options) {
      if (!importer || !packages.some((pkg) => source === pkg || source.startsWith(`${pkg}/`))) {
        return null
      }
      const [fromImporter, fromSelf] = await Promise.all([
        this.resolve(source, importer, {...options, skipSelf: true}),
        this.resolve(source, self, {...options, skipSelf: true}),
      ])
      return fromImporter && fromImporter.id === fromSelf?.id ? {external: true, id: source} : null
    },
  }
}

export default defineConfig({
  build: {
    minify: true,
    rolldownOptions: {
      input: {
        // The telemetry hook spawns this worker from next to the bundle.
        'flushTelemetry.worker': cli('dist/hooks/prerun/flushTelemetry.worker.js'),
        init: cli('dist/exports/_create.js'),
      },
      output: {chunkFileNames: 'chunks/[name]-[hash].js'},
    },
    ssr: true,
  },
  // Telemetry reports this as the CLI version.
  define: {__SANITY_CLI_VERSION__: JSON.stringify(cliVersion)},
  plugins: [
    shareInstalled(['get-it', 'rxjs']),
    // bootstrapLocalTemplate looks for templates next to the bundle.
    viteStaticCopy({
      environment: 'ssr',
      // Copies keep their path from this package (`../@sanity/cli/templates/…`,
      // minus the `../`), so strip `@sanity/cli`.
      targets: [{dest: '.', rename: {stripBase: 2}, src: normalizePath(cli('templates'))}],
    }),
  ],
  ssr: {
    // Installed with create-sanity anyway, so the bundle shares them. Only
    // media aspect pulls use vite's native parser; init skips them without it.
    // @oclif/core requires typescript only to auto-transpile, which init turns
    // off.
    external: ['@sanity/cli-setup', '@sanity/client', '@sanity/telemetry', 'typescript', 'vite'],
    noExternal: true,
  },
})
