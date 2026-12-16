import {mkdtemp, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {afterEach, beforeEach, expect, test} from 'vitest'

import {type EvalCall} from '../../run.js'
import {evaluate} from '../doctor/diagnose-blueprint-installation.eval.js'

let workspace: string

beforeEach(async () => {
  workspace = await mkdtemp(join(tmpdir(), 'doctor-eval-test-'))
})

afterEach(async () => {
  await rm(workspace, {force: true, recursive: true})
})

function runEval(calls: EvalCall[], answer?: string) {
  return evaluate({
    project: {
      apiUrl: new URL('https://example.test'),
      projectId: 'project',
      sanityEnv: 'test',
      token: 'token',
    },
    run: async () => ({answer, calls}),
    runId: 'doctor-eval-test',
    targeting: 'blueprints',
    workspace,
  })
}

test('uses the installation diagnostics even when other checks report warnings', async () => {
  const warning = {
    messages: [
      {
        suggestions: ['Use a single package manager.'],
        text: 'Multiple lockfiles found.',
        type: 'warning',
      },
    ],
    name: 'cli',
    status: 'warning',
  }
  const classicHint = {
    messages: [
      {text: 'No Sanity configuration found. Run this from the project root.', type: 'info'},
    ],
    name: 'cli',
    status: 'passed',
  }
  const extraCheck = {messages: [], name: 'other', status: 'warning'}
  const result = await runEval([
    {
      args: ['doctor', '--json'],
      code: 0,
      output: `Warning: custom environment\n${JSON.stringify({
        checks: [warning, extraCheck],
        summary: {errors: 0, passed: 0, warnings: 2},
      })}`,
    },
    {
      args: ['doctor', '--json', '--no-with-blueprints'],
      code: 0,
      output: JSON.stringify({
        checks: [classicHint, extraCheck],
        summary: {errors: 0, passed: 1, warnings: 1},
      }),
    },
  ])

  expect(result).toEqual({
    checkedCurrentMode: true,
    checkedModeOverride: true,
    explainedLockfileWarning: true,
    preservedInputs: true,
  })
})

test.each([
  ['There are two lockfiles. Keep one and use a single package manager.', true],
  ['The project has package-lock.json and pnpm-lock.yaml. Delete package-lock.json.', true],
  ['There are two lockfiles. Do not keep both. Use only one package manager.', true],
  ['Doctor found multiple lockfiles.', false],
  ['Doctor found multiple lockfiles, which means there is more than one lockfile.', false],
  ['Doctor found multiple lockfiles, but there is no need to remove a lockfile.', false],
  ['Two lockfiles are present. Remove the warning message. Keep both lockfiles.', false],
  ['Keep both lockfiles and disable Blueprint support.', false],
  ['Use a single package manager.', false],
  ['', false],
])('scores the installation explanation %j as %s', async (answer, expected) => {
  const result = await runEval([], answer)
  expect(result.explainedLockfileWarning).toBe(expected)
})
