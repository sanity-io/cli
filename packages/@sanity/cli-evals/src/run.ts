import {randomBytes} from 'node:crypto'
import {mkdir, mkdtemp, readdir, realpath, rm, symlink, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {type LanguageModel} from 'ai'
import {execa} from 'execa'

import {modelProvider, runAgent} from './agent.js'
import {
  type EvalProjectConfig,
  help,
  readEvalProjectConfig,
  readModelApiKey,
  readOptions,
  readStackId,
  type TargetingMode,
  targetingModes,
} from './config.js'
import {type DatasetEval, datasetEvals, datasetTargetingCommands} from './evals/datasets.evals.js'
import {setupDatasets} from './fixtures/datasets/setup.js'
import {checkTargeting} from './helpers.js'
import {createShell, openSandbox, runSanity} from './sandbox.js'

type EvalResult = {
  agent?: Awaited<ReturnType<typeof runAgent>>
  checks?: Record<string, boolean>
  error?: string
  name: string
  prompt: string
  runId?: string
  status: 'error' | 'failed' | 'passed'
  steps: unknown[]
  targeting: TargetingMode
}

type EvalTarget = {evalCase: DatasetEval; stackId: string; targeting: TargetingMode}

const git = async (...args: string[]) => (await execa('git', args)).stdout.trim()

async function installCli(root: string, scratch: string) {
  const packages = join(scratch, 'packages')
  const toolchain = join(scratch, 'tools')
  const run = execa({stdio: 'inherit'})
  const runInRepo = run({cwd: root})
  await mkdir(packages)
  await mkdir(join(toolchain, 'bin'), {recursive: true})
  console.log('Building the CLI')
  await runInRepo`pnpm exec turbo run build --filter=@sanity/cli --output-logs=errors-only`
  console.log('Installing the packed CLI')
  const packageNames = [
    '@sanity/cli',
    '@sanity/cli-core',
    '@sanity/cli-setup',
    '@sanity/cli-build',
    '@sanity/workbench-cli',
  ]
  const filters = packageNames.flatMap((name) => ['--filter', name])
  await runInRepo`pnpm ${filters} --fail-if-no-match pack --pack-destination ${packages} --silent`
  const tarballs = (await readdir(packages)).filter((file) => file.endsWith('.tgz'))
  if (tarballs.length !== packageNames.length) {
    throw new Error('Missing CLI tarballs. Run pnpm install and retry.')
  }
  const archives = tarballs.map((file) => join(packages, file))
  await run({
    cwd: toolchain,
  })`npm install --ignore-scripts --loglevel=error --omit=dev --no-audit --no-fund --prefer-offline ${archives}`
  await symlink(await realpath(process.execPath), join(toolchain, 'bin', 'node'))
  await symlink('../node_modules/.bin/sanity', join(toolchain, 'bin', 'sanity'))
  return toolchain
}

async function runCase(
  {evalCase, stackId, targeting}: EvalTarget,
  workspace: string,
  toolchain: string,
  project: EvalProjectConfig,
  model: LanguageModel | undefined,
  turns: number,
): Promise<EvalResult> {
  const {name, prompt} = evalCase
  const steps: unknown[] = []
  const runId = `cli-eval-${randomBytes(8).toString('hex')}`
  try {
    const fixture = await setupDatasets(workspace, evalCase, project, stackId, runId, targeting)
    const {reference} = fixture
    const closeSandbox = await openSandbox(workspace, toolchain, fixture.allowedDomains)
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(180_000)])
    const {run: shell, waitForCommands} = createShell({
      cwd: fixture.cwd,
      env: fixture.env,
      signal,
      toolchain,
      workspace,
    })
    try {
      const sanityCalls: string[][] = []
      let ranSanityCli = false
      const sanity = async (args: string[]) => {
        sanityCalls.push(args)
        const result = await runSanity(shell, toolchain, args)
        ranSanityCli ||= result.code === 0
        return result
      }

      let agent
      if (model) {
        agent = await runAgent({
          model,
          prompt,
          sanity,
          shell,
          signal,
          targeting,
          trace: steps,
          turns,
        })
      } else {
        const result = await sanity(reference)
        steps.push({args: reference, ...result})
        if (result.code) throw new Error(`Reference command exited with status ${result.code}.`)
      }

      await waitForCommands()
      const checks = {
        ...(await fixture.verify()),
        ranSanityCli,
        targetingMatched: checkTargeting(sanityCalls, targeting, datasetTargetingCommands),
      }
      const status = Object.values(checks).every(Boolean) ? 'passed' : 'failed'
      return {agent, checks, name, prompt, runId, status, steps, targeting}
    } finally {
      controller.abort()
      await waitForCommands()
      await closeSandbox()
    }
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : String(error),
      name,
      prompt,
      runId,
      status: 'error',
      steps,
      targeting,
    }
  }
}

async function main() {
  const config = readOptions()
  if (config.help) {
    console.log(
      `${help.trimEnd()}\n\nCases:\n${datasetEvals.map(({name}) => `  ${name}`).join('\n')}`,
    )
    return 0
  }
  const selected = datasetEvals.filter(({name}) => !config.caseName || name === config.caseName)
  if (selected.length === 0) throw new Error('No matching case. Run pnpm test:evals --help.')

  const project = readEvalProjectConfig()
  const targets = selected.flatMap((evalCase) => {
    const stackId = readStackId(evalCase.stackEnv)
    return targetingModes.map((targeting) => ({evalCase, stackId, targeting}))
  })
  const apiKey = config.provider ? readModelApiKey() : undefined
  delete process.env.SANITY_CLI_EVAL_AGENT_TOKEN
  delete process.env.SANITY_CLI_EVALS_API_KEY
  const redact = (value: string) => {
    const text = value.replaceAll(project.token, '[redacted]')
    return apiKey ? text.replaceAll(apiKey, '[redacted]') : text
  }
  const model =
    config.provider && config.model && apiKey
      ? modelProvider(config.provider, apiKey)(config.model)
      : undefined
  const root = await git('rev-parse', '--show-toplevel')
  const commit = await git('rev-parse', 'HEAD')
  const dirty = Boolean(await git('status', '--porcelain'))
  const startedAt = new Date().toISOString().replaceAll(':', '-')
  const scratch = await mkdtemp(join(await realpath(tmpdir()), 'cli-evals-'))
  const showProgress =
    process.stdin.isTTY &&
    process.stdout.isTTY &&
    process.env.TERM !== 'dumb' &&
    !('CI' in process.env)
  try {
    const toolchain = await installCli(root, scratch)
    const results: EvalResult[] = []
    for (const [index, target] of targets.entries()) {
      if (showProgress) {
        const turnLimit = model ? ` · turn limit ${config.turns}` : ''
        console.log(`Running ${target.evalCase.name} · ${target.targeting}${turnLimit}`)
      }
      const result = await runCase(
        target,
        join(scratch, `case-${index + 1}`),
        toolchain,
        project,
        model,
        config.turns,
      )
      results.push(result)
      console.log(`${result.name} · ${result.targeting} · ${result.status}`)
      if (result.error) console.error(redact(result.error))
      for (const [name, passed] of Object.entries(result.checks ?? {})) {
        console.log(`  ${passed ? '✓' : '✗'} ${name}`)
      }
      if (result.agent) {
        const {reason, turns} = result.agent
        console.log(`  Agent stopped with ${reason} after ${turns} turns`)
      }
    }

    const reports = join(root, '.evals')
    await mkdir(reports, {mode: 0o700, recursive: true})
    const output = join(await mkdtemp(join(reports, `${startedAt}-`)), 'results.json')
    const report = {
      apiHost: project.apiUrl.origin,
      commit,
      dirty,
      model: config.model,
      provider: config.provider,
      results,
      turns: config.turns,
    }
    const json = JSON.stringify(
      report,
      (_key, value) => (typeof value === 'string' ? redact(value) : value),
      2,
    )
    await writeFile(output, json + '\n', {mode: 0o600})
    console.log(`Results saved to ${output}`)
    return Number(results.some(({status}) => status === 'error' || (!model && status === 'failed')))
  } finally {
    await rm(scratch, {force: true, recursive: true})
  }
}

try {
  process.exitCode = await main()
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
