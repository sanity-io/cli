import {execFileSync} from 'node:child_process'
import {mkdir, readdir, writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {parseArgs} from 'node:util'

import {packCliWorkspace} from '../../../../scripts/pack-cli.js'
import {createManifest} from './artifacts.js'

const {values} = parseArgs({
  options: {
    output: {type: 'string'},
  },
})
if (!values.output) throw new Error('Pass --output with an empty artifact directory')

const destination = resolve(process.env.INIT_CWD ?? process.cwd(), values.output)
await mkdir(destination, {recursive: true})
if ((await readdir(destination)).length > 0) throw new Error('CLI artifact directory must be empty')

const root = execFileSync('git', ['rev-parse', '--show-toplevel'], {encoding: 'utf8'}).trim()
execFileSync('pnpm', ['build:cli'], {cwd: root, stdio: 'inherit'})
const tarballs = packCliWorkspace(destination)

const manifest = await createManifest(destination, tarballs)
await writeFile(resolve(destination, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
