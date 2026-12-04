/* eslint-disable no-console */
// Runs a CLI's `init` directly against the fixture with debug logs, to find API calls the fixture is missing.
// Usage: node probe.mjs <path to @sanity/cli/bin/run.js> <path to hook.cjs from a `bench.mjs --keep` run>
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {apiLog, dataset, projectId, startApi} from './fixture.mjs'

const [runJs, hook] = process.argv.slice(2)
const {api, apiUrl} = await startApi()
const dir = mkdtempSync(join(tmpdir(), 'probe-'))
const child = spawn(
  process.execPath,
  [
    runJs,
    'init',
    '--yes',
    '--project',
    projectId,
    '--dataset',
    dataset,
    '--template',
    'clean',
    '--typescript',
    '--output-path',
    join(dir, 'studio'),
    '--package-manager',
    'npm',
    '--no-git',
    '--no-mcp',
    '--no-skills',
    '--no-install',
    '--from-create',
  ],
  {
    cwd: dir,
    env: {
      ...process.env,
      DEBUG: 'sanity:*',
      DO_NOT_TRACK: '1',
      HOME: dir,
      NODE_OPTIONS: `--require=${hook}`,
      SANITY_AUTH_TOKEN: 'benchmark-token',
      SANITY_INTERNAL_ENV: apiUrl,
      XDG_CONFIG_HOME: join(dir, 'cfg'),
    },
  },
)
let out = ''
child.stdout.on('data', (d) => (out += d))
child.stderr.on('data', (d) => (out += d))
const [status] = await once(child, 'close')
console.log(status, out.slice(-6000))
console.log(apiLog.map((l) => `${l.status} ${l.host} ${l.key}${l.search}`).join('\n'))
api.close()
