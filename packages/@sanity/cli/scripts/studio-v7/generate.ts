/**
 * Studio v7 codemod data generator
 *
 * Writes `codemods/studioV7/data.generated.json` from a `sanity` checkout: the v6 to v7 export
 * changes manifest, the versions of the packages it publishes, and the peer dependencies of
 * `sanity`, merged with the reviewed steps in `scripts/studio-v7/migration-steps.json`. The
 * `studio-v7-codemod` agent skill runs it; see `.agents/skills/studio-v7-codemod/SKILL.md`.
 *
 * Regenerate:        tsx scripts/studio-v7/generate.ts --sanity-repo ../sanity
 * Verify freshness:  tsx scripts/studio-v7/generate.ts --sanity-repo ../sanity --check
 *
 * It reads everything from refs, so the checkout's working tree doesn't matter: fetch first. Pass
 * `--vcs jj` in a jj checkout, where refs look like `next-major@origin`.
 */

/* eslint-disable no-console */
import {execFileSync} from 'node:child_process'
import {readFileSync, writeFileSync} from 'node:fs'
import path from 'node:path'
import {parseArgs} from 'node:util'

import {
  buildData,
  type Manifest,
  type MigrationSteps,
  pinnedVersions,
  removedEntries,
  type RepoPackage,
  unexplainedRemovals,
} from '../../src/actions/codemods/studioV7/generate.ts'

const MANIFEST_PATH = 'packages/@repo/test-dts-exports/export-changes/v6-v7-export-changes.json'
const PUBLISHED_PACKAGE = /^packages\/(?:sanity|groq|@sanity\/[^/]+)\/package\.json$/
const PACKAGE_ROOT = path.resolve(import.meta.dirname, '../..')
const DATA_PATH = path.join(PACKAGE_ROOT, 'codemods/studioV7/data.generated.json')
const STEPS_PATH = path.join(import.meta.dirname, 'migration-steps.json')

const {values} = parseArgs({
  options: {
    base: {type: 'string'},
    check: {default: false, type: 'boolean'},
    major: {default: '7', type: 'string'},
    ref: {type: 'string'},
    'sanity-repo': {
      default: process.env.SANITY_REPO ?? path.resolve(PACKAGE_ROOT, '../../../../sanity'),
      type: 'string',
    },
    vcs: {default: 'git', type: 'string'},
  },
})

const repo = path.resolve(values['sanity-repo'])
const jj = values.vcs === 'jj'
const ref = values.ref ?? (jj ? 'next-major@origin' : 'origin/next-major')
const base = values.base ?? (jj ? 'main@origin' : 'origin/main')
const run = (command: string, args: string[]) =>
  execFileSync(command, args, {cwd: repo, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024})

const showAt = (at: string, file: string) =>
  jj
    ? run('jj', ['--no-pager', 'file', 'show', '-r', at, file])
    : run('git', ['show', `${at}:${file}`])
const show = (file: string) => showAt(ref, file)
const list = (dir: string) =>
  (jj
    ? run('jj', ['--no-pager', 'file', 'list', '-r', ref, dir])
    : run('git', ['ls-tree', '-r', '--name-only', ref, '--', dir])
  )
    .split('\n')
    .filter(Boolean)
const [manifestCommit = '', generatedAt = ''] = (
  jj
    ? run('jj', [
        '--no-pager',
        'log',
        '--no-graph',
        '-r',
        ref,
        '-T',
        String.raw`commit_id ++ "\t" ++ committer.timestamp().utc().format("%Y-%m-%dT%H:%M:%SZ")`,
      ])
    : run('git', ['log', '-1', '--format=%H%x09%cI', ref])
)
  .trim()
  .split('\t')

const manifest: Manifest = JSON.parse(show(MANIFEST_PATH))
const repoPackages: RepoPackage[] = list('packages')
  .filter((file) => PUBLISHED_PACKAGE.test(file))
  .map((file) => JSON.parse(show(file)))
const steps: MigrationSteps = JSON.parse(readFileSync(STEPS_PATH, 'utf8'))

const {data, problems} = buildData(
  manifest,
  steps,
  {generatedAt, manifestCommit, range: `${base}..${ref}`},
  pinnedVersions(repoPackages, Number(values.major)),
  removedEntries(
    JSON.parse(showAt(base, 'packages/sanity/package.json')),
    JSON.parse(show('packages/sanity/package.json')),
  ),
)
if (problems.length > 0) {
  console.error(`migration-steps.json disagrees with the manifest:\n- ${problems.join('\n- ')}`)
  process.exit(1)
}

const json = `${JSON.stringify(data, null, 2)}\n`
const relative = path.relative(PACKAGE_ROOT, DATA_PATH)
if (values.check) {
  // Compare the data, not the text: the formatter may lay the committed file out differently
  const committed = `${JSON.stringify(JSON.parse(readFileSync(DATA_PATH, 'utf8')), null, 2)}\n`
  if (committed !== json) {
    console.error(`${relative} is out of date. Regenerate it.`)
    process.exit(1)
  }
  console.log(`${relative} is up to date.`)
} else {
  writeFileSync(DATA_PATH, json)
  console.log(
    [
      `Wrote ${relative} from ${manifestCommit.slice(0, 12)}:`,
      `  ${data.moved.length} moved, ${data.removed.length} removed`,
      `  ${data.removed.filter((entry) => entry.replacement).length} replacements`,
      `  ${unexplainedRemovals(data).length} removals still say only "Removed in v7."`,
      `  ${Object.keys(data.packages.pinned).length} pinned packages`,
    ].join('\n'),
  )
}
