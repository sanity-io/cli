import {mkdtemp, readFile, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {describe, onTestFinished, test} from 'vitest'

import {readEnv} from '../helpers/readEnv.js'
import {runCli} from '../helpers/runCli.js'

const runNewLifecycle =
  process.env.E2E_RUN_NEW_LIFECYCLE === 'true' || process.env.E2E_REGISTRY_MODE === 'true'
const smokeTestTag = 'sanity.cli.smoketest'
const projectsApiBase = 'https://api.sanity.io/v2025-09-22/projects'
const organizationsApiBase = 'https://api.sanity.io/v2025-09-22/organizations'
const claimRequestTimeout = 30_000
const requestAttempts = 3
const requestTimeout = 5000

type ClaimState = 'claimable' | 'claimed' | 'expired'

interface ClaimableProject {
  claimApiUrl: string
  claimToken: string
  claimUrl: string
  projectId: string
}

interface ApiOutcome {
  ok: boolean
  status: number

  diagnostic?: string
  organizationId?: string
}

function requireString(record: Record<string, unknown>, key: string): string {
  const value = record[key]
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`sanity new returned an invalid ${key}`)
  }
  return value
}

function requireHttpsUrl(record: Record<string, unknown>, key: string): string {
  const value = requireString(record, key)

  try {
    if (new URL(value).protocol === 'https:') return value
  } catch {
    // Report the field name without exposing the sensitive value.
  }

  throw new Error(`sanity new returned an invalid ${key}`)
}

function parseMintResponse(stdout: string): Record<string, unknown> {
  let value: unknown
  try {
    value = JSON.parse(stdout)
  } catch {
    throw new Error('sanity new did not return valid JSON')
  }

  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('sanity new did not return a JSON object')
  }

  return value as Record<string, unknown>
}

async function parseClaimableProject(
  record: Record<string, unknown>,
  configPath: string,
): Promise<ClaimableProject> {
  const projectId = requireString(record, 'projectId')
  const claim = JSON.parse(await readFile(configPath, 'utf8')).unclaimedProjects[projectId]
  return {
    claimApiUrl: requireHttpsUrl(record, 'claimApiUrl'),
    claimToken: requireString(claim, 'claimToken'),
    claimUrl: requireHttpsUrl(claim, 'claimUrl'),
    projectId,
  }
}

function validateMintResponse(record: Record<string, unknown>, project: ClaimableProject): void {
  requireString(record, 'dataset')
  requireString(record, 'expiresAt')
  if (requireHttpsUrl(record, 'claimUrl') !== project.claimUrl) {
    throw new Error('sanity new returned a claimUrl that differs from the recovery file')
  }
  if (requireString(record, 'claimToken') !== project.claimToken) {
    throw new Error('sanity new returned a claimToken that differs from the recovery file')
  }
  if ('token' in record) {
    throw new Error('sanity new returned the project access token')
  }
}

function taggedUrl(url: string): string {
  const tagged = new URL(url)
  tagged.searchParams.set('tag', smokeTestTag)
  return tagged.toString()
}

function projectUrl(projectId: string): string {
  return taggedUrl(`${projectsApiBase}/${encodeURIComponent(projectId)}`)
}

function claimLookupUrl(project: ClaimableProject): string {
  const url = new URL(project.claimApiUrl)
  const provisionPath = url.pathname.replace(/\/claim\/?$/u, '')
  if (provisionPath === url.pathname) {
    throw new Error('sanity new returned an invalid claimApiUrl')
  }

  url.pathname = `${provisionPath}/${encodeURIComponent(project.claimToken)}/lookup`
  return taggedUrl(url.toString())
}

function rateLimitBypassHeaders(): Record<string, string> {
  const bypass = process.env.SANITY_INTERNAL_RATELIMIT_BYPASS

  return bypass ? {'x-sanity-ratelimit-bypass': bypass} : {}
}

function authHeaders(token: string): Record<string, string> {
  return {Authorization: `Bearer ${token}`, ...rateLimitBypassHeaders()}
}

async function responseDiagnostic(
  response: Response,
  secrets: string[],
): Promise<string | undefined> {
  let value: unknown
  try {
    value = (await response.json()) as unknown
  } catch {
    return undefined
  }

  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined

  const record = value as Record<string, unknown>
  const fields = [record.error, record.message].filter(
    (field): field is string => typeof field === 'string' && field.length > 0,
  )
  let diagnostic = [...new Set(fields)].join(': ').replaceAll(/\s+/gu, ' ').trim()
  if (!diagnostic) return undefined

  for (const secret of secrets) {
    if (secret) diagnostic = diagnostic.replaceAll(secret, '[redacted]')
  }

  return diagnostic.slice(0, 500)
}

function failureMessage(operation: string, status: number, diagnostic?: string): string {
  return `${operation} failed with HTTP ${status}${diagnostic ? `: ${diagnostic}` : ''}`
}

function isTransientStatus(status: number): boolean {
  return status === 408 || status === 425 || status === 429 || status >= 500
}

function retryDelay(attempt: number, retryAfter: string | null): number {
  if (retryAfter) {
    const seconds = Number(retryAfter)
    const delay = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(retryAfter) - Date.now()
    if (Number.isFinite(delay)) return Math.min(Math.max(delay, 0), 5000)
  }

  return 500 * attempt
}

async function fetchWithRetry(
  operation: string,
  url: string,
  init?: RequestInit,
): Promise<Response> {
  for (let attempt = 1; attempt <= requestAttempts; attempt += 1) {
    let retryAfter: string | null = null
    try {
      const response = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(requestTimeout),
      })
      if (!isTransientStatus(response.status) || attempt === requestAttempts) return response
      retryAfter = response.headers.get('retry-after')
    } catch {
      if (attempt === requestAttempts) {
        throw new Error(`${operation} could not reach the API after ${requestAttempts} attempts`)
      }
    }

    await new Promise((resolve) => setTimeout(resolve, retryDelay(attempt, retryAfter)))
  }

  throw new Error(`${operation} exhausted its retry attempts`)
}

async function claimProject(project: ClaimableProject, token: string): Promise<ApiOutcome> {
  let response: Response
  try {
    response = await fetch(taggedUrl(project.claimApiUrl), {
      // The mint created its own organization and claim hands it to the claimer, so there is no
      // target organization to send.
      body: JSON.stringify({claimToken: project.claimToken}),
      headers: {...authHeaders(token), 'Content-Type': 'application/json'},
      method: 'POST',
      signal: AbortSignal.timeout(claimRequestTimeout),
    })
  } catch {
    throw new Error('Project claim did not receive a response before its deadline')
  }

  if (response.ok) {
    const body = (await response.json().catch(() => undefined)) as unknown
    const organizationId =
      body && typeof body === 'object' && !Array.isArray(body)
        ? (body as Record<string, unknown>).organizationId
        : undefined
    // Not thrown here: the claim has completed, and callers must mark it so before failing, or
    // cleanup treats it as in flight and keeps the project.
    return {
      ok: true,
      organizationId:
        typeof organizationId === 'string' && organizationId.length > 0
          ? organizationId
          : undefined,
      status: response.status,
    }
  }

  // Only this request's 2xx response proves the full claim workflow completed: the API consumes
  // the claim token before its plan reconciliation finishes, so the claim state alone isn't proof.
  const diagnostic = await responseDiagnostic(response, [project.claimToken, token])
  return {diagnostic, ok: false, status: response.status}
}

async function getClaimState(project: ClaimableProject): Promise<ClaimState> {
  const response = await fetchWithRetry('Claim status lookup', claimLookupUrl(project), {
    headers: rateLimitBypassHeaders(),
  })
  if (!response.ok) {
    throw new Error(
      failureMessage(
        'Claim status lookup',
        response.status,
        await responseDiagnostic(response, [project.claimToken]),
      ),
    )
  }

  let value: unknown
  try {
    value = (await response.json()) as unknown
  } catch {
    throw new Error('Claim status lookup did not return valid JSON')
  }

  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Claim status lookup did not return a JSON object')
  }

  const state = (value as Record<string, unknown>).state
  if (state === 'claimable' || state === 'claimed' || state === 'expired') return state

  throw new Error('Claim status lookup returned an invalid state')
}

async function waitForClaimed(project: ClaimableProject): Promise<void> {
  for (let attempt = 1; attempt <= requestAttempts; attempt += 1) {
    const state = await getClaimState(project)
    if (state === 'claimed') return
    if (state === 'expired') throw new Error('Project claim expired before it could be verified')
    if (attempt === requestAttempts) {
      throw new Error('Project claim did not reach the claimed state before its deadline')
    }

    await new Promise((resolve) => setTimeout(resolve, 500 * attempt))
  }
}

async function getProject(projectId: string, token: string): Promise<Response> {
  return fetchWithRetry('Project lookup', projectUrl(projectId), {headers: authHeaders(token)})
}

async function getClaimedProject(projectId: string, token: string): Promise<Response> {
  for (let attempt = 1; attempt <= requestAttempts; attempt += 1) {
    const response = await getProject(projectId, token)
    if (![403, 404].includes(response.status) || attempt === requestAttempts) return response

    await new Promise((resolve) => setTimeout(resolve, 500 * attempt))
  }

  throw new Error('Claimed project lookup exhausted its retry attempts')
}

// Runs after deleteProject: an organization that still holds a project can't be deleted.
async function deleteOrganization(organizationId: string, token: string): Promise<void> {
  const response = await fetchWithRetry(
    'Organization deletion',
    taggedUrl(`${organizationsApiBase}/${encodeURIComponent(organizationId)}`),
    {headers: authHeaders(token), method: 'DELETE'},
  )
  if (!response.ok && response.status !== 404) {
    throw new Error(
      failureMessage(
        'Organization cleanup',
        response.status,
        await responseDiagnostic(response, [token]),
      ),
    )
  }
}

async function deleteProject(projectId: string, token: string): Promise<void> {
  const response = await fetchWithRetry('Project deletion', projectUrl(projectId), {
    headers: authHeaders(token),
    method: 'DELETE',
  })
  if (!response.ok && response.status !== 404) {
    throw new Error(
      failureMessage(
        'Project cleanup',
        response.status,
        await responseDiagnostic(response, [token]),
      ),
    )
  }

  for (let attempt = 1; attempt <= requestAttempts; attempt += 1) {
    const lookup = await getProject(projectId, token)
    if (lookup.status === 404) return
    if (lookup.status !== 200 || attempt === requestAttempts) {
      throw new Error(
        failureMessage(
          'Deleted project verification',
          lookup.status,
          await responseDiagnostic(lookup, [token]),
        ),
      )
    }

    await new Promise((resolve) => setTimeout(resolve, 500 * attempt))
  }
}

function getProjectName(): string {
  const runId = process.env.GITHUB_RUN_ID ?? 'local'
  const nodeMajor = process.versions.node.split('.')[0]
  return `CLI E2E sanity new ${runId} node ${nodeMajor}`
}

describe.skipIf(!runNewLifecycle)('sanity new lifecycle', {timeout: 90_000}, () => {
  test('mints, claims, and deletes a project', async () => {
    const e2eToken = readEnv('SANITY_E2E_TOKEN')
    const displayName = getProjectName()
    const configDir = await mkdtemp(join(tmpdir(), 'sanity-new-lifecycle-'))
    const configPath = join(configDir, 'config.json')
    onTestFinished(() => rm(configDir, {force: true, recursive: true}))

    const result = await runCli({
      args: ['new', displayName, '--json'],
      env: {
        SANITY_AUTH_TOKEN: '',
        SANITY_CLI_CONFIG_PATH: configPath,
        SANITY_CLI_MINT_TAG: smokeTestTag,
      },
    })
    if (result.error) throw result.error
    const mintResponse = parseMintResponse(result.stdout)
    const project = await parseClaimableProject(mintResponse, configPath)
    let claimAttempted = false
    let claimCompleted = false
    let organizationId: string | undefined

    const deleteClaimedResources = async (): Promise<void> => {
      await deleteProject(project.projectId, e2eToken)
      if (organizationId) await deleteOrganization(organizationId, e2eToken)
    }

    onTestFinished(async () => {
      if (!claimCompleted) {
        if (claimAttempted) {
          const state = await getClaimState(project)
          // A claimed token does not mean plan reconciliation finished. Preserve the project
          // rather than risk deleting it while the timed-out request is still running.
          throw new Error(
            `Project cleanup skipped deletion after an incomplete claim request (claim state: ${state})`,
          )
        }

        claimAttempted = true
        const claimResponse = await claimProject(project, e2eToken)
        if (!claimResponse.ok) {
          throw new Error(
            failureMessage('Project cleanup claim', claimResponse.status, claimResponse.diagnostic),
          )
        }

        claimCompleted = true
        organizationId = claimResponse.organizationId
        try {
          await waitForClaimed(project)
        } finally {
          await deleteClaimedResources()
        }
        return
      }

      await deleteClaimedResources()
    })

    validateMintResponse(mintResponse, project)

    claimAttempted = true
    const claimResponse = await claimProject(project, e2eToken)
    if (!claimResponse.ok) {
      throw new Error(
        failureMessage('Project claim', claimResponse.status, claimResponse.diagnostic),
      )
    }
    claimCompleted = true
    organizationId = claimResponse.organizationId
    if (!organizationId) throw new Error('Project claim did not return an organizationId')
    await waitForClaimed(project)

    const projectResponse = await getClaimedProject(project.projectId, e2eToken)
    if (!projectResponse.ok) {
      throw new Error(
        failureMessage(
          'Claimed project lookup',
          projectResponse.status,
          await responseDiagnostic(projectResponse, [e2eToken]),
        ),
      )
    }

    const claimedProject = (await projectResponse.json()) as unknown
    if (!claimedProject || typeof claimedProject !== 'object' || Array.isArray(claimedProject)) {
      throw new Error('Claimed project lookup returned an invalid response')
    }

    const record = claimedProject as Record<string, unknown>
    if (record.organizationId !== organizationId) {
      throw new Error('Claimed project did not stay in the organization it was minted into')
    }
    if (record.displayName !== displayName) {
      throw new Error('Claimed project did not retain its deterministic display name')
    }
  })
})
