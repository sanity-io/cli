/**
 * Studio v7 codemod target check
 *
 * Type-checks every export the codemod points code at (moves, renames and replacements) against
 * a project that has Studio v7 installed, such as `dev/test-studio` in a built `sanity` checkout
 * of the v7 branch. A failure means the manifest, the migration steps or the generator is wrong.
 *
 *   tsx scripts/studio-v7/checkTargets.ts --studio ../sanity/dev/test-studio
 *
 * The check runs in a temporary directory, not in the studio. Target packages the studio has are
 * linked from it. Ones it doesn't have, such as a plugin a removed export moved to, are installed
 * there from npm (at the version the data pins, or `latest`). Their peer dependencies, and any
 * target package npm installed along with them, such as a v6 `@sanity/types` a plugin depends on,
 * are then linked from the studio, so every target is checked against its Studio v7.
 */

/* eslint-disable no-console */
import {spawnSync} from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {parseArgs} from 'node:util'

import {type StudioV7Data} from '../../codemods/studioV7/types.ts'
import {
  studioLinks,
  targetCheckSource,
  targetFailures,
  targetPackages,
} from '../../src/actions/codemods/studioV7/checkTargets.ts'

const PACKAGE_ROOT = path.resolve(import.meta.dirname, '../..')
const DATA_PATH = path.join(PACKAGE_ROOT, 'codemods/studioV7/data.generated.json')

const {values} = parseArgs({options: {studio: {type: 'string'}}})
if (!values.studio) {
  console.error('Pass --studio with the path to a project that has Studio v7 installed.')
  process.exit(1)
}
const studio = path.resolve(values.studio)

/** The directory of `name` as Node resolves it from `from`, walking up the `node_modules`. */
function installedIn(from: string, name: string): string | undefined {
  for (let dir = from; ; dir = path.dirname(dir)) {
    const candidate = path.join(dir, 'node_modules', name)
    if (existsSync(path.join(candidate, 'package.json'))) return candidate
    if (path.dirname(dir) === dir) return undefined
  }
}

/** Links `target` as `name`, in place of whatever is there. */
function link(nodeModules: string, name: string, target: string) {
  const at = path.join(nodeModules, name)
  rmSync(at, {force: true, recursive: true})
  mkdirSync(path.dirname(at), {recursive: true})
  symlinkSync(target, at, 'dir')
}

/** The version of `name` npm installed in the check's own `node_modules`, if any. */
function installedVersion(nodeModules: string, name: string): string | undefined {
  try {
    return JSON.parse(readFileSync(path.join(nodeModules, name, 'package.json'), 'utf8')).version
  } catch {
    return undefined
  }
}

const data: StudioV7Data = JSON.parse(readFileSync(DATA_PATH, 'utf8'))
const {labels, source} = targetCheckSource(data)
const work = mkdtempSync(path.join(tmpdir(), 'studio-v7-targets-'))
const nodeModules = path.join(work, 'node_modules')

try {
  const packages = targetPackages(data)
  const missing = packages.filter((name) => !installedIn(studio, name))

  if (missing.length > 0) {
    const specs = missing.map((name) => `${name}@${data.packages.pinned[name] ?? 'latest'}`)
    console.log(`Installing what ${values.studio} lacks, for the check only: ${specs.join(', ')}`)
    writeFileSync(path.join(work, 'package.json'), '{"private": true}\n')
    const npm = spawnSync(
      'npm',
      [
        'install',
        '--no-audit',
        '--no-fund',
        '--no-package-lock',
        '--ignore-scripts',
        // Peers come from the studio, below
        '--legacy-peer-deps',
        ...specs,
      ],
      {cwd: work, encoding: 'utf8'},
    )
    if (npm.status !== 0) throw new Error(`npm install failed:\n${npm.stdout}${npm.stderr}`)
  }

  const peers = missing.flatMap((name) => {
    const manifest = JSON.parse(readFileSync(path.join(nodeModules, name, 'package.json'), 'utf8'))
    return Object.keys(manifest.peerDependencies ?? {})
  })
  // The studio's copies win over the ones npm installed along with what the studio lacks
  const links = studioLinks([...packages, ...peers], {
    installed: (name) => installedVersion(nodeModules, name),
    missing,
    studio: (name) => installedIn(studio, name),
  })
  for (const {name, replaces, target} of links) {
    if (replaces) console.log(`Using the studio's ${name} instead of ${replaces} from npm.`)
    link(nodeModules, name, target)
  }

  const file = path.join(work, 'studio-v7-codemod-targets.ts')
  writeFileSync(file, source)
  const tsc = spawnSync(
    path.join(PACKAGE_ROOT, 'node_modules/.bin/tsc'),
    [
      // Check the generated file alone, with the settings below rather than the studio's
      '--ignoreConfig',
      '--noEmit',
      '--pretty',
      'false',
      '--skipLibCheck',
      '--strict',
      '--target',
      'es2023',
      '--module',
      'preserve',
      '--moduleResolution',
      'bundler',
      '--jsx',
      'react-jsx',
      file,
    ],
    {cwd: work, encoding: 'utf8'},
  )
  const failures = targetFailures(`${tsc.stdout}${tsc.stderr}`, file, labels)

  if (failures.length > 0 || tsc.status !== 0) {
    console.error(
      failures.length > 0
        ? `${failures.length} of ${labels.size} targets fail:\n- ${failures.join('\n- ')}`
        : `tsc failed:\n${tsc.stdout}${tsc.stderr}`,
    )
    process.exitCode = 1
  } else {
    console.log(`All ${labels.size} targets resolve in ${values.studio}.`)
  }
} finally {
  rmSync(work, {force: true, recursive: true})
}
