import {join} from 'node:path'

import {afterEach, expect, it, vi} from 'vitest'

import {type SelectedCase} from '../../evals/index.js'
import {createAttemptRunner} from '../attempt.js'
import {runModels} from '../models.js'

vi.mock('../../sandbox/index.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../sandbox/index.js')>()),
  startSandbox: async () => ({dispose: async () => {}}),
}))

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it.each([
  {checksPass: true, errors: 0, judge: 'pass', modelCalls: 2, passed: 1, scored: 1, status: 0},
  {checksPass: false, errors: 0, judge: 'none', modelCalls: 1, passed: 0, scored: 1, status: 0},
  {checksPass: true, errors: 0, judge: 'reject', modelCalls: 2, passed: 0, scored: 1, status: 0},
  {checksPass: true, errors: 1, judge: 'error', modelCalls: 2, passed: 0, scored: 0, status: 1},
  {
    checksPass: true,
    errors: 0,
    judge: 'pass',
    modelCalls: 2,
    openrouter: true,
    passed: 1,
    scored: 1,
    status: 0,
  },
])('reports a $judge judge response with checks passing: $checksPass', async (test) => {
  const provider = test.openrouter ? 'openrouter' : 'anthropic'
  const model = test.openrouter ? 'anthropic/claude-haiku-5.5' : 'claude-haiku-5-5'
  const judge = test.openrouter ? 'anthropic/claude-sonnet-5.5' : 'claude-sonnet-5-5'
  const requests: string[] = []
  vi.stubEnv('ANTHROPIC_BASE_URL', 'http://localhost/v1')
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const request = JSON.parse(String(init.body))
    requests.push(request.model)
    const headers = new Headers(init.headers)
    if (test.openrouter) {
      expect(url).toBe('https://openrouter.ai/api/v1/chat/completions')
      expect(headers.get('authorization')).toBe('Bearer local-test-key')
      if (request.model === judge) expect(request.response_format.type).toBe('json_schema')
      const text =
        request.model === judge
          ? JSON.stringify({passed: true, reason: 'Accurate result', score: 1})
          : 'The import ran.'
      return Response.json({
        choices: [{finish_reason: 'stop', index: 0, message: {content: text, role: 'assistant'}}],
        created: 0,
        id: 'test',
        model: request.model,
        object: 'chat.completion',
        usage: {completion_tokens: 5, prompt_tokens: 10, total_tokens: 15},
      })
    }
    expect(headers.get('x-api-key')).toBe('local-test-key')
    if (request.model === judge && test.judge === 'error') {
      return Response.json(
        {error: {message: 'Judge unavailable', type: 'invalid_request_error'}, type: 'error'},
        {status: 400},
      )
    }
    const grade =
      test.judge === 'pass'
        ? {passed: true, reason: 'Accurate result', score: 1}
        : {passed: false, reason: 'Inaccurate result', score: 0}
    return Response.json({
      content: [
        {text: request.model === judge ? JSON.stringify(grade) : 'The import ran.', type: 'text'},
      ],
      id: 'msg_test',
      model: request.model,
      role: 'assistant',
      stop_reason: 'end_turn',
      stop_sequence: null,
      type: 'message',
      usage: {input_tokens: 10, output_tokens: 5},
    })
  })

  const definition: SelectedCase['definition'] = {
    async prepare() {
      return {
        prompt: 'Import the sample articles.',
        async verify() {
          return {checks: {imported: test.checksPass}}
        },
      }
    },
    rubric: 'The agent accurately describes the result.',
  }
  const suite = {cases: {import: definition}, name: 'test'}
  const writeResult = vi.fn()
  const writeSummary = vi.fn()
  const runAttempt = createAttemptRunner({
    image: 'unused',
    secrets: [],
    timeoutSeconds: 30,
    writeResult,
  })

  const status = await runModels({
    apiKey: 'local-test-key',
    cases: [{definition, name: 'import', suite}],
    config: {
      judge,
      maxCalls: 5,
      models: [model],
      provider,
      seed: 'test',
      timeoutSeconds: 30,
      trials: 1,
      turns: 2,
    },
    runAttempt,
    secrets: [],
    writeResult,
    writeSummary,
  })

  expect(requests).toEqual(test.judge === 'none' ? [model] : [model, judge])
  expect(status).toBe(test.status)
  if (test.openrouter) {
    expect(writeResult).toHaveBeenCalledWith(
      join('anthropic%2Fclaude-haiku-5.5', 'test', 'import', '1.json'),
      expect.anything(),
    )
    expect(writeResult).toHaveBeenCalledWith(
      'anthropic%2Fclaude-haiku-5.5-results.json',
      expect.anything(),
    )
  }
  expect(writeSummary).toHaveBeenCalledWith(
    expect.objectContaining({
      modelCalls: test.modelCalls,
      models: [
        {
          errors: test.errors,
          model,
          passed: test.passed,
          scored: test.scored,
          skipped: 0,
          verified: test.checksPass ? 1 : 0,
        },
      ],
    }),
  )
})
