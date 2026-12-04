// Bundles `sanity init` from @sanity/cli into dist/, so create-sanity runs it
// without installing the full CLI.
import {cp, rm} from 'node:fs/promises'
import {builtinModules} from 'node:module'
import {fileURLToPath} from 'node:url'

import {rolldown} from 'rolldown'

const root = new URL('../', import.meta.url)
const cliRoot = new URL('./', import.meta.resolve('@sanity/cli/package.json'))
const cliDist = new URL('dist/', cliRoot)

// Installed with create-sanity anyway, so the bundle shares them.
const shared = ['@sanity/cli-setup', '@sanity/client', '@sanity/telemetry']
// Only media aspect pulls use vite's native parser; init skips them without it.
const external = new Set([...builtinModules, 'vite', ...shared])

await rm(new URL('dist/', root), {force: true, recursive: true})
await rm(new URL('templates/', root), {force: true, recursive: true})

const bundle = await rolldown({
  external: (id) =>
    id.startsWith('node:') || external.has(id) || [...external].some((e) => id.startsWith(`${e}/`)),
  input: {
    // The telemetry hook spawns this worker from next to the bundle.
    'flushTelemetry.worker': fileURLToPath(
      new URL('hooks/prerun/flushTelemetry.worker.js', cliDist),
    ),
    init: fileURLToPath(new URL('exports/_create.js', cliDist)),
  },
  platform: 'node',
  resolve: {conditionNames: ['node', 'import', 'default'], mainFields: ['module', 'main']},
})
await bundle.write({
  chunkFileNames: 'chunks/[name]-[hash].js',
  dir: fileURLToPath(new URL('dist/', root)),
  format: 'esm',
  minify: true,
})
await bundle.close()

// bootstrapLocalTemplate reads templates next to the nearest package.json.
await cp(new URL('templates/', cliRoot), new URL('templates/', root), {recursive: true})
