import {randomBytes} from 'node:crypto'
import {mkdir, mkdtemp, readdir, realpath, rm, symlink, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join, sep} from 'node:path'

import {type LanguageModel} from 'ai'
import {execa} from 'execa'

import {modelProvider, runAgent} from './agent.js'
import {
  type EvalProjectConfig,
  getEvalSandboxTarget,
  help,
  readEvalProjectConfig,
  readModelApiKey,
  readOptions,
  selectEvalCases,
  type TargetingMode,
  targetingModes,
} from './config.js'
import {getStudioPackageSpecs, linkStudioDependencies} from './fixtures/studio.js'
import {createShell, openSandbox, runSanity} from './sandbox.js'

type EvalResult = {
  agent?: Omit<Awaited<ReturnType<typeof runAgent>>, 'answer'>
  apiHost?: string
  checks?: Record<string, boolean>
  error?: string
  name: string
  prompt: string
  runId?: string
  status: 'error' | 'failed' | 'passed'
  steps: unknown[]
  targeting: TargetingMode
}

export type EvalCall = Awaited<ReturnType<typeof runSanity>> & {args: readonly string[]}

export interface EvalContext {
  project: EvalProjectConfig
  run: (
    prompt: string,
    reference: readonly {args: readonly string[]; exitCode?: number}[],
    cwd?: string,
    options?: {loopbackPort: number},
  ) => Promise<{answer?: string; calls: readonly EvalCall[]}>
  runId: string
  targeting: TargetingMode
  workspace: string
}

export type Eval = (context: EvalContext) => Promise<Record<string, boolean>>

interface EvalCase {
  evaluate: Eval
  name: string
  targeting: TargetingMode

  requiresStudio?: boolean
  unauthenticatedHosts?: readonly string[]
}

const caseSuffix = '.eval.ts'

async function discoverCases() {
  const files = await readdir(new URL('evals/', import.meta.url), {recursive: true})
  const cases = files
    .filter((file) => file.endsWith(caseSuffix))
    .map((file) => file.slice(0, -caseSuffix.length).split(sep).join('/'))
    .toSorted()
  const optInSuites = new Set(
    files.flatMap((file) => {
      const [suite, marker, ...rest] = file.split(sep)
      return marker === '.opt-in' && rest.length === 0 ? [suite] : []
    }),
  )
  return {cases, optInSuites}
}

const git = async (...args: string[]) => (await execa('git', args)).stdout.trim()

async function installCli(root: string, scratch: string, includeStudio: boolean) {
  const studioPackages = includeStudio ? await getStudioPackageSpecs(root) : []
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
  // Cached registry metadata can predate the Studio version pinned in the repo.
  const npmCachePolicy = includeStudio ? '--prefer-online' : '--prefer-offline'
  await run({
    cwd: toolchain,
  })`npm install --ignore-scripts --loglevel=error --omit=dev --no-audit --no-fund ${npmCachePolicy} ${archives} ${studioPackages}`
  await symlink(await realpath(process.execPath), join(toolchain, 'bin', 'node'))
  await symlink('../node_modules/@sanity/cli/bin/run.js', join(toolchain, 'bin', 'sanity'))
  return toolchain
}

async function runCase(
  {evaluate, name, requiresStudio, targeting, unauthenticatedHosts}: EvalCase,
  workspace: string,
  toolchain: string,
  project: EvalProjectConfig,
  model: LanguageModel | undefined,
  turns: number,
): Promise<EvalResult> {
  let prompt = ''
  let agent: EvalResult['agent']
  let fixtureApiHost: string | undefined
  const steps: unknown[] = []
  const calls: EvalCall[] = []
  const runId = `cli-eval-${randomBytes(8).toString('hex')}`

  const run: EvalContext['run'] = async (task, reference, cwd = workspace, options) => {
    if (unauthenticatedHosts && options?.loopbackPort !== undefined) {
      throw new Error('Evals with an explicit host allowlist cannot use a loopback API.')
    }
    prompt = task
    const {allowedDomains, apiOrigin, sanityEnv, token} = getEvalSandboxTarget(
      project,
      options?.loopbackPort,
    )
    if (options?.loopbackPort !== undefined) fixtureApiHost = apiOrigin
    const closeSandbox = await openSandbox(
      workspace,
      toolchain,
      unauthenticatedHosts ? [...unauthenticatedHosts] : allowedDomains,
    )
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(180_000)])
    const {run: shell, waitForCommands} = createShell({
      cwd,
      env: {
        SANITY_API_HOST: apiOrigin,
        SANITY_AUTH_TOKEN: unauthenticatedHosts ? undefined : token,
        SANITY_CLI_BLUEPRINTS_ENABLED: String(targeting === 'blueprints'),
        SANITY_INTERNAL_ENV: sanityEnv,
      },
      signal,
      toolchain,
      workspace,
    })
    const sanity = async (args: readonly string[]) => {
      const result = await runSanity(shell, toolchain, args)
      calls.push({args, ...result})
      return result
    }

    try {
      if (model) {
        const {answer, ...result} = await runAgent({
          model,
          prompt,
          sanity,
          shell,
          signal,
          trace: steps,
          turns,
        })
        agent = result
        return {answer, calls}
      }
      for (const {args, exitCode = 0} of reference) {
        const result = await sanity(args)
        steps.push({args, ...result})
        if (result.code !== exitCode) {
          throw new Error(
            `Reference command exited with status ${result.code}. Expected ${exitCode}. See the run report for command output.`,
          )
        }
      }
      return {calls}
    } finally {
      controller.abort()
      await waitForCommands()
      await closeSandbox()
    }
  }

  try {
    if (requiresStudio) await linkStudioDependencies(workspace, toolchain)
    const verified = await evaluate({project, run, runId, targeting, workspace})
    const checks = {ranSanityCli: calls.length > 0, ...verified}
    const status = Object.values(checks).every(Boolean) ? 'passed' : 'failed'
    return {agent, apiHost: fixtureApiHost, checks, name, prompt, runId, status, steps, targeting}
  } catch (error) {
    return {
      apiHost: fixtureApiHost,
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
  const {cases, optInSuites} = await discoverCases()
  if (config.help) {
    const suites = [...new Set(cases.map((name) => name.split('/')[0]))]
    const suiteList = suites.map((name) => `  ${name}${optInSuites.has(name) ? ' (opt-in)' : ''}`)
    console.log(`${help.trimEnd()}\n\nSuites:\n${suiteList.join('\n')}`)
    return 0
  }
  const selected = selectEvalCases(cases, optInSuites, config.caseName)
  if (selected.length === 0) {
    throw new Error(
      'No matching suite or case. Run pnpm test:evals --help to see available suites.',
    )
  }
  const targets = (
    await Promise.all(
      selected.map(async (name) => {
        const {
          evaluate,
          requiresStudio,
          unauthenticatedHosts,
        }: Pick<EvalCase, 'evaluate' | 'requiresStudio' | 'unauthenticatedHosts'> =
          // oxlint-disable-next-line eslint-js/no-restricted-syntax -- Load local TypeScript cases before building the CLI.
          await import(`./evals/${name}${caseSuffix}`)
        return targetingModes.map((targeting) => ({
          evaluate,
          name,
          requiresStudio,
          targeting,
          unauthenticatedHosts,
        }))
      }),
    )
  ).flat()

  const project = readEvalProjectConfig()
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
    const toolchain = await installCli(
      root,
      scratch,
      targets.some(({requiresStudio}) => requiresStudio),
    )
    const results: EvalResult[] = []
    for (const [index, target] of targets.entries()) {
      if (showProgress) {
        const turnLimit = model ? ` · turn limit ${config.turns}` : ''
        console.log(`Running ${target.name} · ${target.targeting}${turnLimit}`)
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
