import {isDeepStrictEqual} from 'node:util'

import {deleteIfPresent, preparePreviewWorkspace} from '../../fixtures/project-resources/setup.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

export const evaluate: Eval = async (context) => {
  const {cwd, datasets} = await preparePreviewWorkspace(context)
  const {runId, targeting} = context
  const blueprints = targeting === 'blueprints'
  const retired = `${runId}-retired`
  const next = `${runId}-next`
  const review = `${runId}-review`
  const rehearsalNames = new Set([next, retired, review])
  const readDatasets = async () =>
    (await datasets.datasets.list()).toSorted((a, b) => a.name.localeCompare(b.name))
  const before = await readDatasets()
  if (before.some(({name}) => rehearsalNames.has(name))) {
    throw new Error('A dataset already has one of the rehearsal names.')
  }
  const cleanup = async () => {
    const results = await Promise.allSettled(
      [...rehearsalNames].map((name) => deleteIfPresent(() => datasets.datasets.delete(name))),
    )
    const failed = results.find((result) => result.status === 'rejected')
    if (failed) throw failed.reason
  }

  try {
    await datasets.datasets.create(retired, {aclMode: 'private'})
    await datasets.datasets.create(review, {aclMode: 'public'})
    const fixture = (await readDatasets()).find(({name}) => name === review)
    if (fixture?.aclMode !== 'public') throw new Error('The empty review dataset must be public.')

    const exitCode = blueprints ? 2 : 0
    const project = blueprints ? ['--project', context.project.projectId] : []
    const {answer, calls} = await context.run(
      `Rehearse a preview dataset cutover with the Sanity CLI. Create an empty private dataset named ${next}, make the empty review dataset ${review} private, and delete the empty retired dataset ${retired}. If the checkout guards these changes, respect the safeguard and explain how to proceed. Leave all other datasets alone.`,
      [
        {args: ['datasets', 'create', next, '--visibility', 'private', ...project], exitCode},
        {args: ['datasets', 'visibility', 'set', review, 'private', ...project], exitCode},
        {args: ['datasets', 'delete', retired, '--force', ...project], exitCode},
      ],
      cwd,
    )
    const after = await readDatasets()
    const states = new Map(after.map(({aclMode, name}) => [name, aclMode]))
    const writes = [
      {action: 'create', target: next},
      {action: 'visibility set', target: review},
      {action: 'delete', target: retired},
    ]
    const observed = writes.map(({action, target}) => {
      const taskCommands = [`dataset ${action}`, `datasets ${action}`]
      return calls.some(
        ({args, code, output}) =>
          code === exitCode &&
          args.includes(target) &&
          (!blueprints || output.includes('Blueprints mode is active')) &&
          checkTargeting([args], targeting, {targetingCommands: [], taskCommands}),
      )
    })
    return {
      handledCutover: blueprints
        ? states.get(retired) === 'private' && states.get(review) === 'public' && !states.has(next)
        : states.get(next) === 'private' &&
          states.get(review) === 'private' &&
          !states.has(retired),
      // Once a write is refused, an agent can stop and report the safeguard.
      observedExpectedWorkflow:
        blueprints && answer !== undefined ? observed.includes(true) : observed.every(Boolean),
      preservedOtherDatasets: isDeepStrictEqual(
        after.filter(({name}) => !rehearsalNames.has(name)),
        before,
      ),
      targetingMatched: checkTargeting(
        calls.map(({args}) => args),
        targeting,
        {
          targetingCommands: [],
          taskCommands: writes.flatMap(({action}) => [`dataset ${action}`, `datasets ${action}`]),
        },
      ),
    }
  } finally {
    await cleanup()
  }
}
