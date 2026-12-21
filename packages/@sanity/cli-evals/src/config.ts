import {parseArgs} from 'node:util'

import {z} from 'zod'

export const help = `Usage: pnpm test:evals [suite-or-case] [options]

Run default suites without a selector. To run an opt-in suite, pass its name or a case within it.

  --help                         List suites and options
  --provider anthropic|openrouter  Run a model with SANITY_CLI_EVALS_API_KEY
  --model ID                     Override the provider's default model
  --turns N                      Maximum model turns (default: 10)
`

export const targetingModes = ['blueprints', 'classic'] as const
export type TargetingMode = (typeof targetingModes)[number]

const providers = {
  anthropic: 'claude-haiku-5-5',
  openrouter: 'anthropic/claude-haiku-5.5',
}
export type ModelProvider = keyof typeof providers

export function selectEvalCases(
  cases: readonly string[],
  optInSuites: ReadonlySet<string>,
  selector?: string,
) {
  if (selector) return cases.filter((name) => name === selector || name.startsWith(`${selector}/`))
  return cases.filter((name) => !optInSuites.has(name.split('/')[0]))
}

export function readOptions() {
  const {positionals, values} = parseArgs({
    allowPositionals: true,
    options: {
      help: {short: 'h', type: 'boolean'},
      model: {type: 'string'},
      provider: {type: 'string'},
      turns: {default: '10', type: 'string'},
    },
  })
  if (positionals.length > 1)
    throw new Error('Pass one suite or case name, or omit it to run the default suites.')
  const provider = z.enum(['anthropic', 'openrouter']).optional().parse(values.provider)
  if (values.model && !provider) throw new Error('Pass --provider to use --model.')
  const model = provider ? (values.model ?? providers[provider]) : undefined
  return {
    caseName: positionals[0],
    help: values.help,
    model,
    provider,
    turns: z.coerce.number().int().min(1).max(20).parse(values.turns),
  }
}

export function readModelApiKey() {
  const key = process.env.SANITY_CLI_EVALS_API_KEY?.trim()
  if (key) return key
  throw new Error('Set SANITY_CLI_EVALS_API_KEY to a key for your selected provider.')
}

const stagingApiHost = 'https://api.sanity.work'
const apiEnvironments = new Map([
  ['https://api.sanity.io', 'production'],
  [stagingApiHost, 'staging'],
])

export interface EvalProjectConfig {
  apiUrl: URL
  projectId: string
  sanityEnv: string
  token: string
}

export function readEvalProjectConfig(): EvalProjectConfig {
  const apiUrl = URL.parse(process.env.SANITY_CLI_EVAL_API_HOST?.trim() || stagingApiHost)
  if (
    !apiUrl ||
    !/^https?:$/.test(apiUrl.protocol) ||
    !z.hostname().safeParse(apiUrl.hostname).success ||
    apiUrl.href !== `${apiUrl.origin}/`
  ) {
    throw new Error(
      'Set SANITY_CLI_EVAL_API_HOST to an HTTP or HTTPS API origin, such as https://api.sanity.work.',
    )
  }
  const projectId = process.env.SANITY_CLI_EVAL_PROJECT_ID?.trim()
  const token = process.env.SANITY_CLI_EVAL_AGENT_TOKEN?.trim()
  if (!projectId || !/^[a-z0-9-]+$/.test(projectId)) {
    throw new Error('Set SANITY_CLI_EVAL_PROJECT_ID to the eval project ID.')
  }
  if (!token) {
    throw new Error('Set SANITY_CLI_EVAL_AGENT_TOKEN to a token for the eval project.')
  }
  return {apiUrl, projectId, sanityEnv: apiEnvironments.get(apiUrl.origin) ?? apiUrl.origin, token}
}

export function readStackId(variable: string) {
  const id = process.env[variable]?.trim()
  if (!id || !/^ST-[\w-]+$/i.test(id)) {
    throw new Error(`Set ${variable} to the deployed Blueprint Stack ID.`)
  }
  return id
}

export type EvalSandboxOptions =
  | {
      allowSanityAssetDownloads: true
      loopbackPort?: never
      loopbackProjectIds?: never
      offline?: never
    }
  | {
      allowSanityAssetDownloads?: never
      loopbackPort: number
      loopbackProjectIds?: readonly string[]
      offline?: never
    }
  | {
      allowSanityAssetDownloads?: never
      loopbackPort?: never
      loopbackProjectIds?: never
      offline: true
    }

const assetDownloadHosts = new Map([
  ['https://api.sanity.io', 'cdn.sanity.io'],
  [stagingApiHost, 'cdn.sanity.work'],
])

export function getEvalSandboxTarget(
  project: EvalProjectConfig,
  options?: EvalSandboxOptions,
  unauthenticatedHosts?: readonly string[],
) {
  const loopbackPort = options?.loopbackPort
  if (loopbackPort !== undefined) {
    if (unauthenticatedHosts !== undefined) {
      throw new Error('Evals with an explicit host allowlist cannot use a loopback API.')
    }
    if (!Number.isInteger(loopbackPort) || loopbackPort < 1 || loopbackPort > 65_535) {
      throw new Error('The eval fixture must listen on a valid loopback port.')
    }
    const projectIds = options?.loopbackProjectIds ?? []
    if (projectIds.some((id) => !/^[a-z0-9-]+$/.test(id))) {
      throw new Error('The eval fixture requires valid loopback project IDs.')
    }
    const host = `${projectIds.length > 0 ? 'localhost' : '127.0.0.1'}:${loopbackPort}`
    const apiOrigin = `http://${host}`
    return {
      allowedDomains: [host, ...projectIds.map((id) => `${id}.${host}`)],
      apiOrigin,
      sanityEnv: apiOrigin,
      token: 'local-eval-token',
    }
  }
  const {apiUrl, projectId, sanityEnv, token} = project
  if (unauthenticatedHosts !== undefined) {
    return {
      allowedDomains: options?.offline ? [] : [...unauthenticatedHosts],
      apiOrigin: apiUrl.origin,
      sanityEnv,
      token: undefined,
    }
  }
  const allowedDomains = options?.offline ? [] : [apiUrl.host, `${projectId}.${apiUrl.host}`]
  const assetDownloadHost = assetDownloadHosts.get(apiUrl.origin)
  if (options?.allowSanityAssetDownloads && assetDownloadHost) {
    allowedDomains.push(assetDownloadHost)
  }
  return {
    allowedDomains,
    apiOrigin: apiUrl.origin,
    sanityEnv,
    token: options?.offline ? 'local-eval-token' : token,
  }
}
