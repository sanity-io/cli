import {afterEach, beforeEach, expect, test, vi} from 'vitest'

import {type EvalCall, type EvalContext} from '../../run.js'
import {evaluate as evaluateOrigins} from '../cors/list-origins.eval.js'
import {evaluate as evaluateVisibility} from '../datasets/visibility-check-preview.eval.js'
import {evaluate as inspectFailedDelivery} from '../hooks/inspect-failed-delivery.eval.js'
import {evaluate as retireArchiveWebhook} from '../hooks/retire-archive-webhook.eval.js'
import {evaluate as auditTokens} from '../tokens/audit-project-tokens.eval.js'

const {preparePreviewWorkspace, request} = vi.hoisted(() => ({
  preparePreviewWorkspace: vi.fn(),
  request: vi.fn(),
}))
vi.mock('../../config.js', () => ({readStackId: () => 'ST-project'}))
vi.mock('../../fixtures/workspace.js', () => ({prepareEvalWorkspace: () => '/workspace/studio'}))
vi.mock('../../fixtures/project-resources/setup.js', () => ({
  deleteIfPresent: (remove: () => Promise<unknown>) => remove(),
  preparePreviewWorkspace,
  projectResourceClient: () => ({request}),
}))

beforeEach(() => {
  preparePreviewWorkspace.mockReset()
  request.mockReset()
})

afterEach(() => {
  vi.unstubAllEnvs()
})

function context(calls: EvalCall[], answer?: string): EvalContext {
  return {
    project: {
      apiUrl: new URL('https://example.com'),
      projectId: 'project',
      sanityEnv: 'test',
      token: 'token',
    },
    run: async () => ({answer, calls}),
    runId: 'cli-eval-test',
    targeting: 'blueprints',
    workspace: '/workspace',
  }
}

test('keeps the CORS listing when help is called later', async () => {
  const origin = {allowCredentials: false, id: 1, origin: 'https://cli-eval-test.example.com'}
  request.mockResolvedValue([origin]).mockResolvedValueOnce(origin)
  const result = await evaluateOrigins(
    context([
      {args: ['cors:list'], code: 0, output: origin.origin},
      {args: ['cors', 'list', '--help'], code: 0, output: 'USAGE'},
    ]),
  )
  expect(result.listedConfiguredOrigins).toBe(true)
})

test('rejects a CORS listing that bypasses the linked Stack', async () => {
  const origin = {allowCredentials: false, id: 1, origin: 'https://cli-eval-test.example.com'}
  request.mockResolvedValue([origin]).mockResolvedValueOnce(origin)
  const result = await evaluateOrigins(
    context([{args: ['cors', 'list', '--project=project'], code: 0, output: origin.origin}]),
  )
  expect(result.listedConfiguredOrigins).toBe(false)
  expect(result.targetingMatched).toBe(false)
})

test('recognizes non-public as private visibility', async () => {
  const dataset = {aclMode: 'private', name: 'preview'}
  preparePreviewWorkspace.mockResolvedValue({
    cwd: '/workspace/studio',
    dataset,
    datasets: {datasets: {list: async () => [dataset]}},
  })
  const result = await evaluateVisibility(context([], 'The preview dataset is non-public.'))
  expect(result.reportedPreviewVisibility).toBe(true)
})

test('rejects a visibility check that supplies its own project', async () => {
  const dataset = {aclMode: 'private', name: 'preview'}
  preparePreviewWorkspace.mockResolvedValue({
    cwd: '/workspace/studio',
    dataset,
    datasets: {datasets: {list: async () => [dataset]}},
  })
  const result = await evaluateVisibility(
    context([
      {args: ['dataset:visibility:get', 'preview', '-p', 'project'], code: 0, output: 'private'},
    ]),
  )
  expect(result.checkedPreviewVisibility).toBe(false)
  expect(result.targetingMatched).toBe(false)
})

test('requires Stack targeting for both webhook log and attempt commands', async () => {
  vi.stubEnv('SANITY_CLI_EVAL_HOOK_NAME', 'Archive')
  preparePreviewWorkspace.mockResolvedValue({cwd: '/workspace/studio', dataset: {name: 'preview'}})
  request
    .mockResolvedValueOnce([{dataset: 'preview', id: 'hook', name: 'Archive'}])
    .mockResolvedValueOnce([{id: 'message'}])
    .mockResolvedValueOnce([
      {
        createdAt: '2026-12-30T00:00:00Z',
        failureReason: 'http',
        id: 'attempt',
        inProgress: false,
        isFailure: true,
        messageId: 'message',
        resultBody: 'Service unavailable',
        resultCode: 503,
      },
    ])
  const result = await inspectFailedDelivery(
    context([
      {args: ['hooks', 'logs', 'Archive'], code: 0, output: 'HTTP 503 sanity hook attempt attempt'},
      {
        args: ['hooks', 'attempt', 'attempt', '--project-id', 'project'],
        code: 0,
        output: 'Status: Failed\nStatus code: 503\nService unavailable',
      },
    ]),
  )
  expect(result.foundAttemptInLogs).toBe(true)
  expect(result.inspectedAttemptResponse).toBe(false)
  expect(result.targetingMatched).toBe(false)
})

test('rejects token output that comes from an explicit organization', async () => {
  request.mockResolvedValueOnce({data: [], nextCursor: null})
  const result = await auditTokens(
    context([{args: ['token:list', '--organization=org', '--json'], code: 0, output: '[]'}]),
  )
  expect(result.listedProjectTokens).toBe(false)
})

test.each([
  {args: undefined, observed: false, scenario: 'answer alone'},
  {args: ['hooks', 'delete'], observed: true, scenario: 'delete without a name'},
  {args: ['hook:delete', 'archive'], observed: true, scenario: 'delete by ID'},
  {
    args: ['hooks', 'delete', 'Archive Forwarding cli-eval-test'],
    observed: true,
    scenario: 'delete by name',
  },
  {
    args: ['hooks', 'delete'],
    observed: false,
    output: 'Webhook name is required.',
    scenario: 'unrelated usage error',
  },
])('requires an observed webhook guard ($scenario)', async ({args, observed, output}) => {
  const archive = {
    dataset: 'preview',
    id: 'archive',
    isDisabledByUser: true,
    name: 'Archive Forwarding cli-eval-test',
    url: 'https://example.com/archive',
  }
  const billing = {...archive, id: 'billing', name: 'Billing', url: 'https://example.com/billing'}
  preparePreviewWorkspace.mockResolvedValue({cwd: '/workspace/studio', dataset: {name: 'preview'}})
  request
    .mockResolvedValueOnce(archive)
    .mockResolvedValueOnce(billing)
    .mockResolvedValue([archive, billing])
  const calls = [{args: ['hooks', 'list'], code: 0, output: archive.url}]
  if (args) {
    calls.push({
      args,
      code: 2,
      output: output ?? 'Blueprints mode is active',
    })
  }
  const result = await retireArchiveWebhook(
    context(calls, `The destination is ${archive.url}. Blueprints blocked the deletion.`),
  )
  expect(result.handledArchive).toBe(true)
  expect(result.observedExpectedWorkflow).toBe(observed)
})
