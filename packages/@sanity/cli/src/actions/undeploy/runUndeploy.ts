import {styleText} from 'node:util'

import {CLIError} from '@oclif/core/errors'
import {exitCodes, type Output, subdebug} from '@sanity/cli-core'
import {getErrorMessage, JsonOutputError} from '@sanity/cli-core/errors'
import {
  type UndeployAdapter,
  type UndeployTarget,
  type UndeployTargetResolution,
} from '@sanity/cli-core/undeploy'
import {confirm, spinner} from '@sanity/cli-core/ux'
import {fetchDeploySummaryDetails, getWorkbenchUrl} from '@sanity/workbench-cli/deploy'
import {formatUndeploySummary} from '@sanity/workbench-cli/undeploy'

import {type UndeployCommand} from '../../commands/undeploy.js'
import {
  type CheckReporter,
  createCollectingReporter,
  createFailFastReporter,
} from '../../util/checks.js'
import {toStderrOutput} from '../../util/toStderrOutput.js'
import {
  describeUndeployTarget,
  renderUndeployPlan,
  undeployLabel,
  type UndeployPlan,
  undeployPlanToJson,
} from './undeployPlan.js'

const undeployDebug = subdebug('undeploy')

type UndeployFlags = UndeployCommand['flags']

export interface UndeployOptions {
  flags: UndeployFlags
  isUnattended: boolean
  output: Output
}

/** What a real undeploy produced — the payload `--json` reports. */
type UndeployResult =
  | {application: null; payload: null; reason: string; undeployed: false}
  | {
      application: object | null
      deletes: UndeployTarget['deletes']
      organizationId?: string
      organizationName?: string | null
      payload: UndeployTarget['payload']
      reason: null
      undeployed: true
      undeployedBy?: string | null
      url: string | null
    }

/**
 * Runs an undeploy in the mode the flags select: a real undeploy fails fast,
 * confirms, and deletes; `--dry-run` drives the same target resolution
 * read-only and renders a plan instead. `--json` emits the same information as
 * machine-readable JSON.
 */
export async function runUndeploy(
  options: UndeployOptions,
  adapter: UndeployAdapter,
): Promise<void> {
  const {flags, output} = options
  const json = !!flags.json
  const emitJson = (payload: unknown) => output.logJson(payload)
  let failurePayload: unknown

  // The JSON payload owns stdout, so the run's progress logs go to stderr; only
  // the final JSON.stringify writes to stdout.
  const runOptions = json ? {...options, output: toStderrOutput(output)} : options

  try {
    if (flags['dry-run']) {
      const reporter = createCollectingReporter()
      const resolution = await resolveTarget(adapter, reporter)
      const plan: UndeployPlan = {
        checks: reporter.results,
        reason: resolution?.type === 'none' ? resolution.message : null,
        target: resolution?.type === 'found' ? resolution.target : null,
        type: adapter.type,
      }
      if (json) {
        const payload = undeployPlanToJson(plan)
        if (plan.checks.some((check) => check.status === 'fail')) failurePayload = payload
        else emitJson(payload)
      } else renderUndeployPlan(plan, output)
      // A blocked plan exits like a real (fail-fast) undeploy would.
      const failed = plan.checks.find((check) => check.status === 'fail')
      if (failed) output.error('Undeploy blocked by failing checks.', {exit: failed.exitCode ?? 1})
      return
    }

    const result = await undeployApp(runOptions, adapter)
    if (json && result) emitJson(result)
  } catch (error) {
    const failure = normalizeFailure(error, adapter.type)
    // Preserve the blocked plan or the existing undeployment failure envelope.
    if (json && !flags['dry-run']) {
      failurePayload = {
        application: null,
        error: {message: failure.message},
        payload: null,
        reason: failure.message,
        undeployed: false,
      }
    }
    if (json && failurePayload !== undefined) {
      throw new JsonOutputError(failure.message, failurePayload, failure.exit)
    }
    output.error(failure.message, {exit: failure.exit})
  }
}

/** The real run: resolve the target, confirm, delete, report. */
async function undeployApp(
  options: UndeployOptions,
  adapter: UndeployAdapter,
): Promise<UndeployResult | undefined> {
  const {flags, output} = options
  const startedAt = Date.now()

  const resolution = await resolveTarget(adapter, createFailFastReporter(output))
  // A resolve failure never lands here: the fail-fast reporter already exited.
  if (!resolution) return undefined
  if (resolution.type === 'none') {
    output.log(`${resolution.message}.`)
    if (resolution.solution) output.log(`${resolution.solution}.`)
    output.log('Nothing to undeploy.')
    return {application: null, payload: null, reason: resolution.message, undeployed: false}
  }

  const {target} = resolution
  const summaryDetails = target.organizationId
    ? fetchDeploySummaryDetails(target.organizationId)
    : undefined

  if (!flags.yes && options.isUnattended) {
    throw new CLIError('Undeploy requires confirmation. Pass --yes to continue.', {
      exit: exitCodes.USAGE_ERROR,
    })
  }

  if (!flags.yes) {
    const shouldUndeploy = await confirm({
      default: false,
      message: confirmUndeployMessage(target),
    })
    if (!shouldUndeploy) {
      throw new CLIError('Undeploy cancelled', {exit: exitCodes.USER_ABORT})
    }
  }

  const label = undeployLabel(target, adapter.type)
  const spin = spinner(`Undeploying ${label}`).start()
  try {
    await adapter.undeploy(target)
  } catch (error) {
    spin.fail()
    undeployDebug(`Error undeploying ${label}`, error)
    // Labeled here, where the target is known — `normalizeFailure` only sees the adapter type.
    throw new CLIError(`Error undeploying ${label}: ${getErrorMessage(error)}`, {
      exit: exitCodes.RUNTIME_ERROR,
    })
  }
  spin.succeed()

  const details = await summaryDetails
  printUndeployed(target, output, {...details, durationMs: Date.now() - startedAt})

  return {
    application: target.application ?? null,
    deletes: target.deletes,
    payload: target.payload,
    reason: null,
    undeployed: true,
    url: target.url,
    ...(target.organizationId && {
      organizationId: target.organizationId,
      organizationName: details?.organizationName ?? null,
      undeployedBy: details?.userName ?? null,
    }),
  }
}

/**
 * Resolves the undeploy target and reports the verdict as a check, shared by
 * both modes so a real run and a dry run can't diverge.
 */
async function resolveTarget(
  adapter: UndeployAdapter,
  reporter: CheckReporter,
): Promise<UndeployTargetResolution | null> {
  const spin = spinner('Checking application info').start()

  let resolution: UndeployTargetResolution
  try {
    resolution = await adapter.resolveTarget()
  } catch (error) {
    spin.fail()
    undeployDebug('Failed to resolve undeploy target', error)
    reporter.report({
      message: `Failed to resolve undeploy target: ${getErrorMessage(error)}`,
      status: 'fail',
    })
    return null
  }

  spin[resolution.type === 'found' ? 'succeed' : 'fail']()
  reporter.report(describeUndeployTarget(resolution))
  return resolution
}

function confirmUndeployMessage(target: UndeployTarget): string {
  if (target.deletes === 'config') {
    return `This will delete the ${styleText('yellow', target.title ?? 'deployed config')}.
Are you ${styleText('red', 'sure')} you want to undeploy?`
  }

  if (target.type === 'coreApp') {
    return `This will undeploy the following application:

    Title: ${styleText('yellow', target.title || '(untitled application)')}
    ID:    ${styleText('yellow', target.id)}

The application will no longer be available for any of your users if you proceed.

Are you ${styleText('red', 'sure')} you want to undeploy?`
  }

  return `This will undeploy ${styleText('yellow', target.url ?? target.id)} and make it unavailable for your users.
Are you ${styleText('red', 'sure')} you want to undeploy?`
}

function printUndeployed(
  target: UndeployTarget,
  output: Output,
  summary: {
    durationMs: number
    hostSlug?: string | null
    organizationName?: string | null
    userName?: string | null
  },
): void {
  if (target.deletes === 'config') {
    output.log(
      formatUndeploySummary({
        ...summary,
        organizationId: target.organizationId,
        title: target.title ?? 'Deployed config',
        url: target.url ?? getWorkbenchUrl(target.organizationId),
      }),
    )
    return
  }

  if (target.organizationId) {
    output.log(
      formatUndeploySummary({
        ...summary,
        organizationId: target.organizationId,
        title: target.title ?? target.id,
        type: target.type,
        url: getWorkbenchUrl(target.organizationId, summary.hostSlug),
      }),
    )
    return
  }

  if (target.type === 'coreApp') {
    output.log(
      `\n${styleText('bold', '⏱️ Application undeploy scheduled.')} It might be a few minutes until ${
        target.title ? styleText('italic', `'${target.title}'`) : 'your application'
      } is unavailable.`,
    )
    output.log(
      `\n${styleText('bold', 'Remember to remove `deployment.appId` from your application configuration')} to avoid errors when redeploying.`,
    )
    return
  }

  output.log(
    `\nStudio undeploy scheduled. It might be a few minutes until ${target.url ?? 'your studio'} is unavailable.`,
  )
}

/** The one failure diagnosis both the stderr message and the `--json` envelope read. */
function normalizeFailure(
  error: unknown,
  type: UndeployAdapter['type'],
): {exit: number; message: string} {
  // Ctrl+C on the confirmation prompt isn't a real failure
  if (error instanceof Error && error.name === 'ExitPromptError') {
    return {exit: exitCodes.USER_ABORT, message: 'Undeploy cancelled'}
  }
  // A failed check already carries its own message and exit code
  if (error instanceof CLIError) {
    return {exit: error.oclif?.exit ?? 1, message: error.message}
  }
  const label = type === 'coreApp' ? 'application' : 'studio'
  undeployDebug(`Error undeploying ${label}`, error)
  return {
    exit: exitCodes.RUNTIME_ERROR,
    message: `Error undeploying ${label}: ${getErrorMessage(error)}`,
  }
}
