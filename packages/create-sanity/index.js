#!/usr/bin/env node
import {resolve} from 'node:path'
import {parseArgs} from 'node:util'

import {getLocalTelemetryDenial, getTelemetryTokenDigest} from '@sanity/cli-setup/telemetry'

import {reportBlueprintSetup} from './reportBlueprintSetup.js'

const windowsControlCExit = 0xc0_00_01_3a
const args = process.argv.slice(2)
const separator = args.indexOf('--')
const flags = separator === -1 ? args : args.slice(0, separator)
const blueprintFlag = flags.findLast((flag) =>
  ['--blueprints', '--no-blueprints', '--no-with-blueprints', '--with-blueprints'].includes(flag),
)
const useBlueprints = blueprintFlag
  ? blueprintFlag === '--blueprints' || blueprintFlag === '--with-blueprints'
  : /^(1|true|y|yes)$/i.test(process.env.SANITY_CLI_BLUEPRINTS_ENABLED ?? '')
const shouldReport =
  useBlueprints && !flags.includes('--help') && !flags.includes('-h') && !getLocalTelemetryDenial()
const startedAt = shouldReport ? performance.now() : 0
let reported = false
let route = 'delegated'
let tokenDigest

if (shouldReport) {
  process.once('SIGINT', cancel)
  // Init exits the process itself when it fails, so report from the exit event.
  process.once('exit', reportExit)
}

try {
  const options = useBlueprints && getBlueprintOptions(args, process.env.SANITY_AUTH_TOKEN)
  if (options) {
    route = 'standalone'
    if (flags.includes('--with-blueprints')) {
      process.stderr.write(
        'Warning: The --with-blueprints flag is deprecated. Use --blueprints instead.\n',
      )
    }
    if (shouldReport) tokenDigest = getTelemetryTokenDigest(options.token)
    // eslint-disable-next-line eslint-js/no-restricted-syntax -- load Blueprint setup after routing
    const {bootstrapBlueprint} = await import('./bootstrapBlueprint.js')
    await bootstrapBlueprint(options, (message) => process.stdout.write(`${message}\n`))
  } else {
    // eslint-disable-next-line eslint-js/no-restricted-syntax -- load init after routing
    const {runInit} = await import('./dist/init.js')
    await runInit(args, shouldReport ? rememberTokenDigest : undefined)
  }
} catch (err) {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`)
  process.exitCode = 1
}

function reportExit(code) {
  if (code === 0) return reportOutcome('success')
  const cancelled = code === 3 || code === 130 || code >>> 0 === windowsControlCExit
  reportOutcome(cancelled ? 'cancelled' : 'failed')
}

function cancel() {
  reportOutcome('cancelled')
  if (process.platform === 'win32') return process.exit(windowsControlCExit)
  process.kill(process.pid, 'SIGINT')
}

function rememberTokenDigest(digest) {
  tokenDigest = digest
}

function reportOutcome(result) {
  if (reported || !tokenDigest) return
  reported = true
  const durationMs = Math.round(performance.now() - startedAt)
  try {
    reportBlueprintSetup(route, result, durationMs, tokenDigest)
  } catch {
    // Telemetry is best effort.
  }
}

function getBlueprintOptions(argv, authToken) {
  const token = authToken?.trim()
  if (!token) return

  let values
  try {
    values = parseArgs({
      args: argv,
      options: {
        blueprints: {type: 'boolean'},
        dataset: {type: 'string'},
        'no-blueprints': {type: 'boolean'},
        'no-with-blueprints': {type: 'boolean'},
        organization: {type: 'string'},
        'output-path': {type: 'string'},
        project: {short: 'p', type: 'string'},
        'project-name': {type: 'string'},
        visibility: {type: 'string'},
        'with-blueprints': {type: 'boolean'},
        yes: {short: 'y', type: 'boolean'},
      },
    }).values
  } catch {
    return
  }

  const {dataset, organization, project, visibility} = values
  const projectName = values['project-name']?.trim()
  if (!values.yes || !dataset) return
  if (visibility !== undefined && visibility !== 'public') return
  const existingProject =
    project && values['project-name'] === undefined && organization === undefined
  const newProject = project === undefined && projectName && organization
  if (!existingProject && !newProject) return

  return {
    dataset,
    organization,
    outputPath: resolve(values['output-path'] ?? '.'),
    project,
    projectName,
    token,
    visibility,
  }
}
