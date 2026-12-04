/* eslint-disable no-console */
// Summarize bench results: node analyze.mjs results/*.jsonl
import {readFileSync} from 'node:fs'
import {basename} from 'node:path'

const isNpm = (p) => /(?:npm-cli\.js|\/npm)$/.test(p.argv[0] ?? '')
const phaseNames = [
  'launcher fetch',
  'CLI install',
  'CLI boot',
  'init (API + scaffold)',
  'project npm install',
  'finish',
]
const launcher = (p) => p.argv[0].includes('create-sanity')
const cli = (p) => p.argv[0].endsWith('@sanity/cli/bin/run.js') && p.argv[1] === 'init'
const cliInstall = (p) => isNpm(p) && p.argv[1] === 'install' && p.cwd.includes('cli-dependencies')
const projectInstall = (p) => isNpm(p) && p.argv[1] === 'install' && p.cwd.endsWith('/studio')
const sum = (ts) => ts.reduce((a, t) => a + (t.size ?? 0), 0) / 1e6

const rows = []
for (const file of process.argv.slice(2)) {
  for (const line of readFileSync(file, 'utf8').split('\n').filter(Boolean)) {
    const r = JSON.parse(line)
    if (r.code !== 0) {
      console.error(`skipping failed run ${r.version} ${r.mode} #${r.index} (exit ${r.code})`)
      continue
    }
    rows.push({...analyze(r), key: basename(file, '.jsonl')})
  }
}

function analyze(r) {
  const starts = r.procs.filter((p) => p.ev === 'start')
  const find = (pred, ev = 'start') => {
    const s = starts.find((p) => pred(p))
    return s && (ev === 'start' ? s : r.procs.find((p) => p.pid === s.pid && p.ev === ev))
  }

  const tLauncher = find(launcher).t
  const tCli = find(cli).t
  const tCliFirst = find(cli, 'firstWrite').t
  // Runs with --no-install have no project install; its phase is then zero-length at the end.
  const tProj = find(projectInstall)?.t ?? r.totalMs
  const tProjEnd = find(projectInstall, 'exit')?.t ?? r.totalMs
  const bounds = [0, tLauncher, tCli, tCliFirst, tProj, tProjEnd, r.totalMs]
  const phases = Object.fromEntries(phaseNames.map((n, i) => [n, bounds[i + 1] - bounds[i]]))

  const inWindow = (a, b) => r.tarballs.filter((t) => t.t >= a && t.t < b)
  const cliTars = inWindow(tLauncher, tCli)
  const launcherTars = inWindow(-Infinity, tLauncher)
  const projTars = inWindow(tProj, tProjEnd + 1)

  // Longest stretch with no output: what an agent watching the terminal sees as "hung".
  const times = [0, ...r.lines.map((l) => l.t), r.totalMs]
  let silent = 0
  for (let i = 1; i < times.length; i++) silent = Math.max(silent, times[i] - times[i - 1])

  const gyp = starts
    .filter((p) => p.argv[0].endsWith('node-gyp.js'))
    .map((p) => ({
      ms: r.procs.find((e) => e.pid === p.pid && e.ev === 'exit').t - p.t,
      where: p.cwd.includes('cli-dependencies') || p.cwd.includes('_npx') ? 'cli' : 'project',
    }))

  return {
    cliInstallNpm: find(cliInstall) ? find(cliInstall, 'exit').t - find(cliInstall).t : 0,
    du: r.du,
    gypCliMs: gyp.filter((g) => g.where === 'cli').reduce((a, g) => a + g.ms, 0),
    gypProjectMs: gyp.filter((g) => g.where === 'project').reduce((a, g) => a + g.ms, 0),
    phases,
    silentMs: silent,
    tarballs: {
      cli: [cliTars.length + launcherTars.length, sum(cliTars) + sum(launcherTars)],
      launcher: [launcherTars.length, sum(launcherTars)],
      project: [projTars.length, sum(projTars)],
    },
    timeToCliReady: tCliFirst,
    totalMs: r.totalMs,
  }
}

const median = (xs) => {
  const s = xs.toSorted((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const sec = (ms) => (ms / 1000).toFixed(1)
const groups = Object.groupBy(rows, (r) => r.key)
const keys = Object.keys(groups)

console.log(`| Metric (median, s) | ${keys.join(' | ')} |`)
console.log(`| --- | ${keys.map(() => '---:').join(' | ')} |`)
const row = (label, f, fmt = sec) =>
  console.log(`| ${label} | ${keys.map((k) => fmt(median(groups[k].map(f)))).join(' | ')} |`)
row('**Total**', (r) => r.totalMs)
console.log(
  `| ↳ runs | ${keys.map((k) => groups[k].map((r) => sec(r.totalMs)).join(', ')).join(' | ')} |`,
)
for (const p of phaseNames) row(p, (r) => r.phases[p])
row('Time until `sanity init` is running', (r) => r.timeToCliReady)
row('Longest silent gap', (r) => r.silentMs)
row('fsevents node-gyp rebuild (CLI)', (r) => r.gypCliMs)
row('fsevents node-gyp rebuild (project)', (r) => r.gypProjectMs)
const n = (x) => String(Math.round(x))
const mb = (x) => x.toFixed(1)
row('Tarballs fetched: launcher + CLI', (r) => r.tarballs.cli[0], n)
row('MB fetched: launcher + CLI', (r) => r.tarballs.cli[1], mb)
row('Tarballs fetched: project deps', (r) => r.tarballs.project[0], n)
row('MB fetched: project deps', (r) => r.tarballs.project[1], mb)
row('On disk: CLI (MB)', (r) => r.du.cliDependencies + r.du.npx, n)
row('On disk: project node_modules (MB)', (r) => r.du.projectNodeModules, n)
row('On disk: npm cache (MB)', (r) => r.du.npmCache, n)
