/**
 * Studio v7 codemod target check
 *
 * Type-checks every export the codemod points code at (moves, renames and replacements) against
 * a project that has Studio v7 installed, such as `dev/test-studio` in a built `sanity` checkout
 * of the v7 branch. A failure means the manifest, the migration steps or the generator is wrong.
 *
 *   tsx scripts/studio-v7/checkTargets.ts --studio ../sanity/dev/test-studio
 */

/* eslint-disable no-console */
import {spawnSync} from 'node:child_process'
import {readFileSync, rmSync, writeFileSync} from 'node:fs'
import path from 'node:path'
import {parseArgs} from 'node:util'

import {type StudioV7Data} from '../../codemods/studioV7/types.ts'
import {
  targetCheckSource,
  targetFailures,
} from '../../src/actions/codemods/studioV7/checkTargets.ts'

const PACKAGE_ROOT = path.resolve(import.meta.dirname, '../..')
const DATA_PATH = path.join(PACKAGE_ROOT, 'codemods/studioV7/data.generated.json')

const {values} = parseArgs({options: {studio: {type: 'string'}}})
if (!values.studio) {
  console.error('Pass --studio with the path to a project that has Studio v7 installed.')
  process.exit(1)
}

const data: StudioV7Data = JSON.parse(readFileSync(DATA_PATH, 'utf8'))
const {labels, source} = targetCheckSource(data)
const file = path.join(path.resolve(values.studio), 'studio-v7-codemod-targets.ts')
writeFileSync(file, source)

try {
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
    {cwd: path.dirname(file), encoding: 'utf8'},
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
  rmSync(file, {force: true})
}
