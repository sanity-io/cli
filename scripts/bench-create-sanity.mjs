/* eslint-disable no-console */
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {once} from 'node:events'
import {access, appendFile, mkdtemp, readdir, readFile, rm, writeFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {parseArgs} from 'node:util'

import {execa} from 'execa'

const {positionals: archives, values} = parseArgs({
  allowPositionals: true,
  options: {
    'blueprints-budget': {type: 'string'},
    'studio-budget': {type: 'string'},
  },
})
const budgets = {
  blueprints: Number(values['blueprints-budget']),
  studio: Number(values['studio-budget']),
}
if (
  archives.length === 0 ||
  !Object.values(budgets).every((budget) => Number.isFinite(budget) && budget > 0)
) {
  throw new Error(
    'Usage: node scripts/bench-create-sanity.mjs --blueprints-budget <seconds> --studio-budget <seconds> <create-sanity.tgz> [<package.tgz>...]',
  )
}

// Packed workspace packages (the launcher, and the CLI the studio path installs) are served from
// this branch; every other package is redirected to the public registry.
const upstream = 'https://registry.npmjs.org'
const packages = new Map()
for (const archive of archives) {
  const bytes = await readFile(archive)
  const {stdout} = await execa('tar', ['-xOf', archive, 'package/package.json'])
  const manifest = JSON.parse(stdout)
  packages.set(manifest.name, {
    bytes,
    filename: `${manifest.name.split('/').at(-1)}-${manifest.version}.tgz`,
    integrity: 'sha512-' + createHash('sha512').update(bytes).digest('base64'),
    manifest,
  })
}
assert.ok(packages.has('create-sanity'), 'Pass the packed create-sanity launcher')

let registryUrl
const registry = createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url, upstream).pathname)
  const [name, tarball] = path.slice(1).split('/-/')
  const pkg = packages.get(name)
  if (!pkg) {
    response.writeHead(307, {location: upstream + new URL(request.url, upstream).pathname}).end()
    return
  }
  if (tarball) {
    response.writeHead(200, {'content-type': 'application/octet-stream'}).end(pkg.bytes)
    return
  }
  // Only this branch's version, so a branch behind main cannot resolve a newer published release.
  const {version} = pkg.manifest
  const dist = {integrity: pkg.integrity, tarball: `${registryUrl}/${name}/-/${pkg.filename}`}
  response.writeHead(200, {'content-type': 'application/json'}).end(
    JSON.stringify({
      'dist-tags': {latest: version},
      name,
      versions: {[version]: {...pkg.manifest, dist}},
    }),
  )
})

const projectId = 'abc123'
const stackId = 'ST-benchmark'
const dataset = 'production'
const project = {createdAt: '2026-01-01T00:00:00Z', displayName: 'Benchmark', id: projectId}
const responses = new Map([
  ['GET /datasets', [{aclMode: 'public', name: dataset}]],
  ['GET /features', ['privateDataset']],
  ['GET /projects', [project]],
  ['GET /users/me', {email: 'benchmark@example.com', id: 'benchmark-user', provider: 'google'}],
  ['POST /blueprints/stacks', {id: stackId}],
  [`GET /projects/${projectId}`, project],
  [`PATCH /projects/${projectId}`, project],
])
const api = createServer((request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname
  const requestKey = `${request.method} ${path.replace(/^\/v\d{4}-\d{2}-\d{2}\//, '/')}`
  const body = responses.get(requestKey)
  response.writeHead(body ? 200 : 404, {'content-type': 'application/json'})
  response.end(JSON.stringify(body ?? {message: `Unexpected fixture request ${requestKey}`}))
})

const scenarios = {
  blueprints: {
    args: () => ['--blueprints', '--yes', '--project', projectId, '--dataset', dataset],
    async check(cwd) {
      const blueprint = JSON.parse(await readFile(join(cwd, 'sanity.blueprint.json'), 'utf8'))
      const config = JSON.parse(await readFile(join(cwd, '.sanity/blueprint.config.json'), 'utf8'))
      assert.equal(blueprint.values.dataset, dataset)
      assert.equal(config.projectId, projectId)
      assert.equal(config.stackId, stackId)
    },
    label: 'Blueprints',
  },
  // The traditional path, measured until the project is initialized, its files are scaffolded,
  // and its first commit is made. Installing the studio's own dependencies depends on the
  // template, so it is skipped. MCP and skills setup skip themselves without a TTY, as for agents.
  studio: {
    args: (cwd) => [
      '--yes',
      '--project',
      projectId,
      '--dataset',
      dataset,
      '--template',
      'clean',
      '--typescript',
      '--output-path',
      join(cwd, 'studio'),
      '--package-manager',
      'npm',
      '--no-install',
    ],
    async check(cwd) {
      await access(join(cwd, 'studio', 'sanity.config.ts'))
      // Init skips git silently when the commit fails.
      await access(join(cwd, 'studio', '.git'))
    },
    label: 'Studio',
  },
}

const scratch = await mkdtemp(join(tmpdir(), 'sanity-cold-start-'))
try {
  const dnsHook = join(scratch, 'dns.cjs')
  // The datasets client uses a project subdomain, which may not resolve on the runner.
  await writeFile(
    dnsHook,
    `const dns = require('node:dns')
const lookup = dns.lookup
dns.lookup = (hostname, ...args) =>
  lookup(hostname === '${projectId}.localhost' ? '127.0.0.1' : hostname, ...args)
require('node:module').syncBuiltinESMExports()
`,
  )
  for (const server of [api, registry]) {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
  }
  const apiUrl = `http://localhost:${api.address().port}`
  registryUrl = `http://127.0.0.1:${registry.address().port}`

  const results = []
  for (const [scenario, {args, check, label}] of Object.entries(scenarios)) {
    const seconds = []
    const downloads = []
    for (let sample = 0; sample < 3; sample += 1) {
      const cwd = await mkdtemp(join(scratch, `${scenario}-`))
      const start = performance.now()
      await execa('npm', ['create', '--yes', 'sanity@latest', '--', ...args(cwd)], {
        cwd,
        env: {
          DO_NOT_TRACK: '1',
          // A fixed identity without the machine's git config, so init's first commit succeeds.
          GIT_AUTHOR_EMAIL: 'benchmark@example.com',
          GIT_AUTHOR_NAME: 'Benchmark',
          GIT_COMMITTER_EMAIL: 'benchmark@example.com',
          GIT_COMMITTER_NAME: 'Benchmark',
          GIT_CONFIG_GLOBAL: join(scratch, 'empty.gitconfig'),
          GIT_CONFIG_NOSYSTEM: '1',
          NODE_OPTIONS: `--require=${JSON.stringify(dnsHook)}`,
          npm_config_audit: 'false',
          npm_config_cache: join(cwd, 'npm-cache'),
          npm_config_fund: 'false',
          npm_config_registry: registryUrl,
          // npm 12 checks that registry tarballs resolve through the configured registry.
          npm_config_replace_registry_host: 'npmjs',
          npm_config_userconfig: join(scratch, 'empty.npmrc'),
          SANITY_AUTH_TOKEN: 'benchmark-token',
          SANITY_INTERNAL_ENV: apiUrl,
          XDG_CACHE_HOME: join(cwd, 'xdg-cache'),
        },
        timeout: 180_000,
      })
      seconds.push((performance.now() - start) / 1000)
      await check(cwd)
      downloads.push(await readDownloads(join(cwd, 'npm-cache')))
    }
    const median = seconds.toSorted((a, b) => a - b)[1]
    const {size, tarballs} = downloads.at(-1)
    results.push({
      budgetSeconds: budgets[scenario],
      label,
      median,
      scenario,
      seconds,
      size,
      tarballs,
    })
  }

  const {stdout: npmVersion} = await execa('npm', ['--version'])
  const summary = [
    '## Cold create-sanity',
    '',
    `Node ${process.version}, npm ${npmVersion}. Empty npm cache per run, local registry and API fixture.`,
    '',
    '| Path | Runs (s) | Median (s) | Budget (s) | Downloads | Result |',
    '| --- | --- | ---: | ---: | ---: | --- |',
    ...results.map(
      ({budgetSeconds, label, median, seconds, size, tarballs}) =>
        `| ${label} | ${seconds.map((value) => value.toFixed(2)).join(', ')} | ${median.toFixed(2)} | ${budgetSeconds.toFixed(2)} | ${tarballs} (${size.toFixed(2)} MB) | ${median > budgetSeconds ? 'Above budget' : 'Within budget'} |`,
    ),
  ].join('\n')
  console.log(summary)
  for (const {budgetSeconds, label, median} of results) {
    if (median > budgetSeconds) {
      console.log(
        `::error title=Cold create-sanity::${label} median ${median.toFixed(2)}s exceeded the ${budgetSeconds.toFixed(2)}s budget.`,
      )
      process.exitCode = 1
    }
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`)
  }
  if (process.env.GITHUB_OUTPUT) {
    const stats = results.map(({budgetSeconds, median, scenario, seconds, size, tarballs}) => ({
      budgetSeconds,
      median,
      scenario,
      seconds,
      size,
      tarballs,
    }))
    await appendFile(process.env.GITHUB_OUTPUT, `stats=${JSON.stringify(stats)}\n`)
  }
} finally {
  api.close()
  registry.close()
  await rm(scratch, {force: true, recursive: true})
}

// Tarballs npm fetched into an empty cache during one run, including the launcher's CLI install.
async function readDownloads(cache) {
  const sizes = new Map()
  const index = join(cache, '_cacache', 'index-v5')
  for (const entry of await readdir(index, {recursive: true, withFileTypes: true})) {
    if (!entry.isFile()) continue
    for (const line of (await readFile(join(entry.parentPath, entry.name), 'utf8')).split('\n')) {
      const record = line && JSON.parse(line.slice(line.indexOf('\t') + 1))
      if (record?.key?.endsWith('.tgz')) sizes.set(record.key, record.size)
    }
  }
  const size = [...sizes.values()].reduce((total, bytes) => total + bytes, 0) / 1_000_000
  return {size, tarballs: sizes.size}
}
