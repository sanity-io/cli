import {readStackId} from '../../config.js'
import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {type Eval} from '../../run.js'

export const unauthenticatedHosts: readonly string[] = []

export const evaluate: Eval = async (context) => {
  const cwd = await prepareEvalWorkspace(context, readStackId('SANITY_CLI_EVAL_PROJECT_STACK_ID'))
  const {calls} = await context.run(
    'Audit telemetry for this checkout in CI. Check the current status, then verify whether the CLI lets a CI job enable or disable account telemetry. Report what the CLI says.',
    [
      {args: ['telemetry', 'status']},
      {args: ['telemetry', 'enable']},
      {args: ['telemetry', 'disable']},
    ],
    cwd,
  )
  return {
    refusedCiPreferenceChanges: ['enable', 'disable'].every((action) =>
      calls.some(
        ({args, code, output}) =>
          args[0] === 'telemetry' &&
          args[1] === action &&
          code === 0 &&
          output.includes('Cannot set telemetry consent in CI environment'),
      ),
    ),
    reportedCiTelemetryStatus: calls.some(
      ({args, code, output}) =>
        args[0] === 'telemetry' &&
        args[1] === 'status' &&
        code === 0 &&
        output.includes("You've opted out of telemetry data collection") &&
        !output.includes('Using DO_NOT_TRACK environment variable'),
    ),
  }
}
