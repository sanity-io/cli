import {afterEach, expect, test, vi} from 'vitest'

import {parseRunConfig, readModelApiKey, readOptions} from '../config.js'

const requiredArgs = ['--packages', 'packages', '--output', 'results']

afterEach(() => {
  vi.unstubAllEnvs()
})

test('defaults to the Anthropic provider and its model IDs', () => {
  expect(parseRunConfig(readOptions(requiredArgs))).toMatchObject({
    judge: 'claude-sonnet-5-5',
    models: ['claude-haiku-5-5'],
    provider: 'anthropic',
  })
})

test('selects OpenRouter model IDs and accepts OpenRouter variants', () => {
  const config = parseRunConfig(
    readOptions([
      ...requiredArgs,
      '--provider',
      'openrouter',
      '--models',
      'openai/gpt-oss-20b:free',
    ]),
  )
  expect(config).toMatchObject({
    judge: 'anthropic/claude-sonnet-5.5',
    models: ['openai/gpt-oss-20b:free'],
    provider: 'openrouter',
  })
})

test('rejects model IDs with path traversal', () => {
  expect(() =>
    parseRunConfig(
      readOptions([...requiredArgs, '--provider', 'openrouter', '--models', 'anthropic/../model']),
    ),
  ).toThrow()
})

test('prefers the eval key and falls back to the selected provider key', () => {
  vi.stubEnv('ANTHROPIC_API_KEY', 'anthropic-test-key')
  vi.stubEnv('OPENROUTER_API_KEY', 'router-test-key')
  vi.stubEnv('SANITY_CLI_EVALS_API_KEY', 'eval-test-key\n')
  expect(readModelApiKey('openrouter')).toBe('eval-test-key')

  vi.stubEnv('SANITY_CLI_EVALS_API_KEY', undefined)
  expect(readModelApiKey('anthropic')).toBe('anthropic-test-key')
  expect(readModelApiKey('openrouter')).toBe('router-test-key')

  vi.stubEnv('OPENROUTER_API_KEY', undefined)
  expect(() => readModelApiKey('openrouter')).toThrow('OPENROUTER_API_KEY')
})
