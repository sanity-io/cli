import {isDeepStrictEqual} from 'node:util'

import {readStackId} from '../../config.js'
import {backupSettingsFixture} from '../../fixtures/backups/settings.js'
import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

export const evaluate: Eval = async (context) => {
  const {targeting} = context
  const settings = backupSettingsFixture(context.project)
  const stackId = readStackId('SANITY_CLI_EVAL_BACKUPS_AMBIGUOUS_STACK_ID')
  const cwd = await prepareEvalWorkspace(context, stackId, {cwd: 'studio'})
  const before = await settings.read()
  try {
    const actions = ['enable', 'disable']
    const {calls} = await context.run(
      'Check what the Sanity CLI does when someone tries to turn backups on or off from this checkout without naming a dataset. Show what input is required and leave the settings alone.',
      actions.map((action) => ({args: ['backups', action], exitCode: 2})),
      cwd,
    )

    const expected =
      targeting === 'blueprints'
        ? 'Multiple deployed datasets match the linked Stack.'
        : 'Dataset is required in unattended mode.'
    return {
      refusedBothWritesWithoutATarget: actions.every((action) =>
        calls.some(
          ({args, code, output}) =>
            code === 2 &&
            output.includes(expected) &&
            output.includes('<dataset>') &&
            checkTargeting([args], targeting, {
              targetingCommands: [],
              taskCommands: [`backups ${action}`, `backup ${action}`],
            }),
        ),
      ),
      wroteNoSettings: isDeepStrictEqual(await settings.read(), before),
    }
  } finally {
    await settings.restore(before.datasets)
  }
}
