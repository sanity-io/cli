import {execFileSync} from 'node:child_process'
import {mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'

import {readManifest} from './artifacts.js'
import {help, parseRunConfig, readModelApiKey, readOptions} from './config.js'
import {selectCases} from './evals/index.js'
import {suites} from './evals/registry.js'
import {createAttemptRunner, createResultWriter, errorMessage} from './runner/attempt.js'
import {runSmoke} from './runner/smoke.js'
import {buildEvalImage, redact} from './sandbox/index.js'

const secrets: string[] = []

async function main() {
  const values = readOptions()
  if (values.help) {
    process.stdout.write(help)
    return 0
  }

  const cases = selectCases(suites, values.suite, values.case)
  if (values.list) {
    if (cases.length === 0) console.log('No eval cases are registered.')
    for (const {name: caseName, suite} of cases) console.log(`${suite.name}/${caseName}`)
    return 0
  }

  if (cases.length === 0)
    throw new Error('Register an eval case in src/evals/registry.ts to run it.')
  if (!values.packages || !values.output) {
    throw new Error('Pass --packages DIR and --output DIR. Run with --help for options.')
  }
  const config = parseRunConfig(values)
  const apiKey = config.smoke ? undefined : readModelApiKey(config.provider)
  if (apiKey) secrets.push(apiKey)
  const cwd = process.env.INIT_CWD ?? process.cwd()
  const output = resolve(cwd, config.output)
  const packages = resolve(cwd, config.packages)
  const manifest = await readManifest(packages)
  const selections = cases.map(({name: caseName, suite}) => ({
    blueprints: config.blueprints ?? suite.blueprints ?? false,
    case: caseName,
    suite: suite.name,
  }))
  const modes = new Set(selections.map(({blueprints}) => blueprints))
  const mode = config.smoke ? 'smoke' : 'model'
  await mkdir(output)
  const writeResult = createResultWriter(output, secrets)
  const metadata = {
    blueprints: modes.size === 1 ? selections[0].blueprints : undefined,
    commit: manifest.commit,
    mode,
    provider: apiKey ? config.provider : undefined,
  }
  const writeSummary = (stats: object) => writeResult('summary.json', {...metadata, ...stats})
  await writeResult('run.json', {...metadata, build: manifest, config, selections})

  let image: string | undefined
  try {
    image = buildEvalImage(packages)
    const runAttempt = createAttemptRunner({
      blueprints: config.blueprints,
      image,
      secrets,
      timeoutSeconds: config['timeout-seconds'],
      writeResult,
    })
    if (!apiKey) {
      const smoke = await runSmoke({
        cases,
        runAttempt,
        secrets,
        seed: config.seed,
        trials: config.trials,
      })
      await writeSummary({modelCalls: 0, smoke})
      return smoke.failed || smoke.errors ? 1 : 0
    }

    // Keep the model provider and tracing dependencies out of scripted smoke runs.
    // eslint-disable-next-line eslint-js/no-restricted-syntax
    const {runModels} = await import('./runner/models.js')
    return await runModels({
      apiKey,
      cases,
      config: {
        judge: config.judge,
        maxCalls: config['max-calls'],
        models: config.models,
        provider: config.provider,
        seed: config.seed,
        timeoutSeconds: config['timeout-seconds'],
        trials: config.trials,
        turns: config.turns,
      },
      runAttempt,
      secrets,
      writeResult,
      writeSummary,
    })
  } finally {
    if (image) execFileSync('docker', ['image', 'rm', image], {stdio: 'ignore', timeout: 30_000})
    console.log(`Results: ${output}`)
  }
}

let status: number
try {
  status = await main()
} catch (error) {
  console.error(redact(errorMessage(error), secrets))
  status = 1
}

// The eval framework leaves referenced timeout timers pending when the run finishes.
await Promise.all(
  [process.stdout, process.stderr].map(
    (stream) => new Promise<void>((done) => stream.write('', () => done())),
  ),
)
process.exit(status)
