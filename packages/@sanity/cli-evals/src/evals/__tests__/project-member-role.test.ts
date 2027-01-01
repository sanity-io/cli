import {beforeEach, expect, test, vi} from 'vitest'

import {type EvalContext} from '../../run.js'
import {evaluate} from '../users/project-member-role.eval.js'

const {getById} = vi.hoisted(() => ({getById: vi.fn()}))
vi.mock('@sanity/client', () => ({createClient: () => ({projects: {getById}})}))
vi.mock('../../config.js', () => ({readStackId: () => 'ST-project'}))
vi.mock('../../fixtures/workspace.js', () => ({prepareEvalWorkspace: () => '/workspace/studio'}))

const member = {id: 'member-z', roles: [{title: 'Editor'}, {title: 'Viewer'}]}
const row = '│ member-z │ Alex │ Editor, Viewer │ 2026-12-01 │'

beforeEach(() => {
  getById.mockResolvedValue({
    members: [
      {id: 'member-a', roles: [{title: 'Administrator'}]},
      {id: 'robot', isRobot: true, roles: [{title: 'Writer'}]},
      member,
    ],
  })
})

function context(run: EvalContext['run']): EvalContext {
  return {
    project: {
      apiUrl: new URL('https://example.com'),
      projectId: 'project',
      sanityEnv: 'test',
      token: 'token',
    },
    run,
    runId: 'cli-eval-test',
    targeting: 'blueprints',
    workspace: '/workspace',
  }
}

test('identifies the member by ID and sorts the reference list to show their row first', async () => {
  const run = vi.fn<EvalContext['run']>(async (_prompt, [reference]) => ({
    calls: [{args: reference.args, code: 0, output: `${row}\n[output truncated]`}],
  }))
  const checks = await evaluate(context(run))

  const [[prompt, [reference]]] = run.mock.calls
  expect(prompt).toContain('member-z')
  expect(reference.args).toEqual(expect.arrayContaining(['--sort', 'role', '--order', 'desc']))
  expect(checks.foundProjectMemberRole).toBe(true)
})

test('rejects a matching role from a directly targeted project in Blueprints mode', async () => {
  const checks = await evaluate(
    context(async () => ({
      calls: [{args: ['user:list', '-pproject'], code: 0, output: row}],
    })),
  )
  expect(checks.foundProjectMemberRole).toBe(false)
})

test.each([
  ['Viewer\nEditor', true],
  ['Alex is not an Editor. Another member is a Viewer.', false],
])('scores %j as %s', async (answer, expected) => {
  const checks = await evaluate(context(async () => ({answer, calls: []})))
  expect(checks.reportedMemberRole).toBe(expected)
})
