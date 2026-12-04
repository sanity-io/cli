/* eslint-disable no-console */
// Times unattended `npm create sanity@<version>` end to end and records per-phase timings.
// Usage: node bench.mjs <create-sanity version> <runs> <cold|warm> <outfile.jsonl> [--keep]
// Packages come from the real npm registry; the Sanity API is a local fixture (fixture.mjs).
// HOME, npm cache, and XDG dirs are isolated: fresh per run in cold mode, shared and primed in warm mode.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {appendFileSync, createWriteStream} from 'node:fs'
import {mkdir, mkdtemp, readdir, readFile, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {apiLog, dataset, projectId, startApi} from './fixture.mjs'

const [version, runsArg, mode, outFile] = process.argv.slice(2)
const runs = Number(runsArg)
const keep = process.argv.includes('--keep')
if (!version || !runs || !['cold', 'warm'].includes(mode) || !outFile) {
  throw new Error('Usage: node bench.mjs <version> <runs> <cold|warm> <outfile.jsonl> [--keep]')
}

const {api, apiUrl} = await startApi()

const root = await mkdtemp(join(tmpdir(), `create-sanity-bench-${version}-${mode}-`))
const hook = join(root, 'hook.cjs')
// Loaded into every node process (npm, launcher, CLI, nested npm installs) via NODE_OPTIONS.
await writeFile(
  hook,
  `const fs = require('node:fs')
const dns = require('node:dns')
const lookup = dns.lookup
dns.lookup = (hostname, ...args) => lookup(hostname.endsWith('.localhost') ? '127.0.0.1' : hostname, ...args)
require('node:module').syncBuiltinESMExports()
const file = process.env.BENCH_PROC_LOG
if (file) {
  const rec = (ev, extra) => {
    try {
      fs.appendFileSync(file, JSON.stringify({t: Date.now(), ev, pid: process.pid, ppid: process.ppid, argv: process.argv.slice(1).map((a) => a.slice(-160)), cwd: process.cwd(), ...extra}) + '\\n')
    } catch {}
  }
  rec('start')
  let first = true
  for (const s of [process.stdout, process.stderr]) {
    const w = s.write.bind(s)
    s.write = (...a) => { if (first) { first = false; rec('firstWrite') } return w(...a) }
  }
  process.on('exit', (code) => rec('exit', {code}))
}
`,
)

// Shared across samples in warm mode; recreated per sample in cold mode.
let shared
async function freshEnvDirs(base) {
  const home = join(base, 'home')
  await mkdir(home, {recursive: true})
  return {
    cache: join(base, 'npm-cache'),
    home,
    xdgCache: join(base, 'xdg-cache'),
    xdgConfig: join(base, 'xdg-config'),
  }
}

if (mode === 'warm') {
  shared = await freshEnvDirs(join(root, 'shared'))
  // Prime caches with one untimed run.
  await runSample(-1)
}

for (let i = 0; i < runs; i++) {
  const result = await runSample(i)
  appendFileSync(outFile, JSON.stringify(result) + '\n')
  console.log(JSON.stringify(summarize(result)))
}

api.close()
if (keep) {
  console.log(`kept ${root}`)
} else {
  await rm(root, {force: true, recursive: true})
}

async function runSample(index) {
  const sampleDir = join(root, `sample-${index}`)
  await mkdir(sampleDir, {recursive: true})
  const dirs = shared ?? (await freshEnvDirs(sampleDir))
  const procLog = join(sampleDir, 'proc.jsonl')
  const outputPath = join(sampleDir, 'studio')
  const lines = []
  const logStream = createWriteStream(join(sampleDir, 'output.log'))
  apiLog.length = 0
  const cacheStartedAt = Date.now()

  const t0 = Date.now()
  const child = spawn(
    'npm',
    [
      'create',
      '--yes',
      `sanity@${version}`,
      '--',
      '--yes',
      '--project',
      projectId,
      '--dataset',
      dataset,
      '--template',
      'clean',
      '--typescript',
      '--output-path',
      outputPath,
      '--package-manager',
      'npm',
      '--no-git',
      '--no-mcp',
      '--no-skills',
      // Measure until files are scaffolded; the studio's own dependency install is template-driven.
      '--no-install',
    ],
    {
      cwd: sampleDir,
      env: {
        ...process.env,
        BENCH_PROC_LOG: procLog,
        // Measure the local path, not CI-specific behavior.
        CI: undefined,
        DO_NOT_TRACK: '1',
        HOME: dirs.home,
        NODE_OPTIONS: `--require=${JSON.stringify(hook)}`,
        npm_config_audit: 'false',
        npm_config_cache: dirs.cache,
        npm_config_fund: 'false',
        npm_config_update_notifier: 'false',
        npm_config_userconfig: join(dirs.home, '.npmrc'),
        SANITY_AUTH_TOKEN: 'benchmark-token',
        SANITY_INTERNAL_ENV: apiUrl,
        XDG_CACHE_HOME: dirs.xdgCache,
        XDG_CONFIG_HOME: dirs.xdgConfig,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  )
  for (const [name, stream] of [
    ['out', child.stdout],
    ['err', child.stderr],
  ]) {
    let buf = ''
    stream.on('data', (chunk) => {
      const t = Date.now() - t0
      logStream.write(chunk)
      buf += chunk
      const parts = buf.split('\n')
      buf = parts.pop()
      for (const line of parts)
        if (line.trim()) lines.push({line: line.slice(0, 300), stream: name, t})
    })
  }
  const timer = setTimeout(() => child.kill('SIGKILL'), 15 * 60_000)
  const [code] = await once(child, 'close')
  clearTimeout(timer)
  const totalMs = Date.now() - t0
  logStream.end()

  const procs = (await readFile(procLog, 'utf8').catch(() => ''))
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l))
    .map((p) => ({...p, t: p.t - t0}))
  const tarballs = await readTarballs(dirs.cache, cacheStartedAt, t0)

  return {
    apiRequests: apiLog.map(({host, key, status}) => `${status} ${host.split(':')[0]} ${key}`),
    code,
    du: {
      cliDependencies: await du(join(dirs.xdgCache, '.sanity', 'cli-dependencies')),
      npmCache: await du(dirs.cache),
      npx: await du(join(dirs.cache, '_npx')),
      projectNodeModules: await du(join(outputPath, 'node_modules')),
    },
    index,
    lines,
    mode,
    node: process.version,
    procs,
    tarballs,
    totalMs,
    version,
  }
}

// Tarballs fetched into npm's cacache during this sample, with fetch time relative to t0.
async function readTarballs(cache, since, t0) {
  const out = []
  const walk = async (dir) => {
    for (const entry of await readdir(dir, {withFileTypes: true}).catch(() => [])) {
      const p = join(dir, entry.name)
      if (entry.isDirectory()) await walk(p)
      else {
        for (const line of (await readFile(p, 'utf8')).split('\n')) {
          const json = line.slice(line.indexOf('\t') + 1)
          if (!json) continue
          try {
            const e = JSON.parse(json)
            if (e.key?.endsWith('.tgz') && e.time >= since) {
              out.push({
                key: e.key.replace(/^.*registry\.npmjs\.org\//, ''),
                size: e.size,
                t: e.time - t0,
              })
            }
          } catch {
            // Skip partially written index lines.
          }
        }
      }
    }
  }
  await walk(join(cache, '_cacache', 'index-v5'))
  return out
}

async function du(path) {
  const child = spawn('du', ['-sk', path], {stdio: ['ignore', 'pipe', 'ignore']})
  let s = ''
  child.stdout.on('data', (d) => (s += d))
  await once(child, 'close')
  const kb = Number(s.split('\t')[0])
  return Number.isFinite(kb) && s ? Math.round(kb / 1024) : 0
}

function summarize(r) {
  return {
    code: r.code,
    i: r.index,
    mode: r.mode,
    tarballMB: +(r.tarballs.reduce((a, b) => a + (b.size ?? 0), 0) / 1e6).toFixed(1),
    tarballs: r.tarballs.length,
    totalS: +(r.totalMs / 1000).toFixed(1),
    version: r.version,
  }
}
