// Bundles `sanity init` from @sanity/cli into dist/, so create-sanity runs it
// without installing the full CLI.
import {fileURLToPath} from 'node:url'

import {defineConfig, normalizePath} from 'vite'
import {viteStaticCopy} from 'vite-plugin-static-copy'

const cli = (path: string) =>
  fileURLToPath(new URL(path, import.meta.resolve('@sanity/cli/package.json')))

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
  plugins: [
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
    external: ['@sanity/cli-setup', '@sanity/client', '@sanity/telemetry', 'typescript', 'vite'],
    noExternal: true,
  },
})
