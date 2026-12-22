import {expect, test, vi} from 'vitest'

import {type EvalCall, type EvalContext} from '../../run.js'
import {evaluate as evaluateOrigins} from '../cors/list-origins.eval.js'
import {evaluate as evaluateVisibility} from '../datasets/visibility-check-preview.eval.js'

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
