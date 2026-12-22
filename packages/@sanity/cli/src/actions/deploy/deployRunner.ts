import {CLIError} from '@oclif/core/errors'
import {exitCodes, type Output} from '@sanity/cli-core'
import {JsonOutputError} from '@sanity/cli-core/errors'
import {type WorkbenchDeployPayload} from '@sanity/workbench-cli/deploy'
import {type CliNotice} from '@sanity/workbench-cli/notices'

import {createCollectingReporter, createFailFastReporter} from '../../util/checks.js'
import {toStderrOutput} from '../../util/toStderrOutput.js'
import {type DeployCheck, type DeployCheckReporter, type DeployTarget} from './deployChecks.js'
import {deployDebug} from './deployDebug.js'
import {
  type DeploymentFile,
  type DeploymentPlan,
  deploymentPlanToJson,
  isDeployable,
  renderDeploymentPlan,
} from './deploymentPlan.js'
import {getDeployErrorMessage} from './serviceUnavailable.js'
import {type DeployAppOptions} from './types.js'

export interface DeployResult {
  application: object | null
  payload: DeployPayload

  action?: DeployTarget['action']
  deployedBy?: string | null
  /** Resolved server-side, so it stays out of the local payload. */
  installationId?: string
  notices?: CliNotice[]
  organizationName?: string | null
  url?: string | null
}

/** Collected locally, so a dry run reports it too. */
export interface DeployPayload extends Partial<WorkbenchDeployPayload> {
  /** The configured `deployment.appId`; `null` when the deploy would mint one. */
  appId: string | null
  isAutoUpdating: boolean
  type: 'coreApp' | 'studio'
  version: string | null

  /**
   * The aspect-document sync a media-library config deploy will run: every
   * config field is upserted, stored definitions without a matching config
   * field are deleted (the config mirrors into the library). Collected during
   * planning, so a `--dry-run --json` consumer sees the deletions too.
   */
  aspectSync?: {
    deleteIds: string[]
    mediaLibraryId: string
    upsertIds: string[]
  }
  organizationId?: string
  projectId?: string
}

/**
 * The parts of a deploy that differ between core apps and studios. The shared
 * sequence — mode selection, error handling, the dry-run plan, `--json` — lives
 * in `runDeploy`.
 */
export interface DeploySpec {
  /** Files a real deploy would upload, listed only for the dry-run plan. */
  listFiles: (options: DeployAppOptions) => Promise<DeploymentFile[]>
  /** The step sequence; every step reports through `reporter`. */
  run: (options: DeployAppOptions, reporter: DeployCheckReporter) => Promise<DeployResult | void>
  type: 'coreApp' | 'studio'
}

/**
 * Runs a deploy in the mode the flags select: a real deploy fails fast and
 * mutates, `--dry-run` drives the same `run` sequence read-only and renders a
 * plan, and `--json` emits the same information as machine-readable JSON.
 */
export async function runDeploy(options: DeployAppOptions, spec: DeploySpec): Promise<void> {
  const {output} = options
  const json = !!options.flags.json
  const emitJson = (payload: unknown) => output.logJson(payload)
  let failurePayload: unknown

  // The JSON payload owns stdout, so the run's progress logs go to stderr; only
  // the final JSON.stringify writes to stdout.
  const runOptions = json ? {...options, output: toStderrOutput(output)} : options

  try {
    if (options.flags['dry-run']) {
      const plan = await collectPlan(runOptions, spec)
      if (json) {
        const payload = deploymentPlanToJson(plan)
        if (isDeployable(plan)) emitJson(payload)
        else failurePayload = payload
      } else renderDeploymentPlan(plan, output)
      exitIfBlocked(plan, output)
      return
    }

    const failFast = createFailFastReporter(runOptions.output)
    const warnings: string[] = []
    const result = await spec.run(runOptions, {
      report(check) {
        if (check.status === 'warn') warnings.push(check.message)
        failFast.report(check)
      },
    })

    if (json && result) emitJson({deployed: true, notices: [], reason: null, warnings, ...result})
  } catch (error) {
    const failure = normalizeFailure(error, spec.type)
    // Preserve the blocked plan or the existing deployment failure envelope.
    if (json && !options.flags['dry-run']) {
      failurePayload = {
        application: null,
        deployed: false,
        error: {message: failure.message},
        payload: null,
        reason: failure.message,
      }
    }
    if (json && failurePayload !== undefined) {
      throw new JsonOutputError(failure.message, failurePayload, failure.exit)
    }
    output.error(failure.message, {exit: failure.exit})
  }
}

/** Runs the step sequence read-only and gathers the plan a dry run reports. */
async function collectPlan(options: DeployAppOptions, spec: DeploySpec): Promise<DeploymentPlan> {
  const reporter = createCollectingReporter<DeployCheck>()
  const result = await spec.run(options, reporter)
  const plan: DeploymentPlan = {
    checks: reporter.results,
    files: [],
    payload: result?.payload ?? null,
    target:
      reporter.results.find((check) => check.target && check.status !== 'fail')?.target ?? null,
    type: spec.type,
  }
  // A blocked deploy uploads nothing, so only enumerate files for a deployable plan.
  if (isDeployable(plan)) plan.files = await spec.listFiles(options)
  return plan
}

/** Exits like a real (fail-fast) deploy would, on the first failing check's exit code. */
function exitIfBlocked(plan: DeploymentPlan, output: Output): void {
  if (isDeployable(plan)) return
  const failed = plan.checks.find((check) => check.status === 'fail')
  output.error('Deploy blocked by failing checks.', {exit: failed?.exitCode ?? 1})
}

/** The one failure diagnosis both the stderr message and the `--json` envelope read. */
function normalizeFailure(
  error: unknown,
  type: 'coreApp' | 'studio',
): {exit: number; message: string} {
  // Ctrl+C on an interactive prompt isn't a real failure
  if (error instanceof Error && error.name === 'ExitPromptError') {
    return {exit: exitCodes.RUNTIME_ERROR, message: 'Deployment cancelled by user'}
  }
  // A failed check already carries its own message and exit code
  if (error instanceof CLIError) {
    return {exit: error.oclif?.exit ?? 1, message: error.message}
  }
  deployDebug(`Error deploying ${type === 'coreApp' ? 'application' : 'studio'}`, error)
  return {
    exit: exitCodes.RUNTIME_ERROR,
    message: `Error deploying ${type === 'coreApp' ? 'application' : 'studio'}: ${getDeployErrorMessage(error)}`,
  }
}
