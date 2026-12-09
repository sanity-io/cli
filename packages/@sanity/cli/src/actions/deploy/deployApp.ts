import {basename, dirname} from 'node:path'
import {styleText} from 'node:util'

import {
  type CoreAppManifest,
  extractCoreAppManifest,
  resolveTitleUpdate,
} from '@sanity/cli-build/_internal/manifest'
import {type AppVisibility, exitCodes} from '@sanity/cli-core'
import {getErrorMessage} from '@sanity/cli-core/errors'
import {nodeReadableFromWeb} from '@sanity/cli-core/request'
import {getCoreAppUrl} from '@sanity/cli-core/util'
import {confirm, spinner} from '@sanity/cli-core/ux'
import {resolveAppEntry} from '@sanity/workbench-cli/build'
import {
  confirmDashboard2Replacement,
  createCoreApp,
  deployConfig,
  deployWorkbenchApp,
  fetchDeploySummaryDetails,
  fetchOrganizationSummary,
  formatDeploySummary,
  getApplicationUrl,
  getWorkbench,
  getWorkbenchUrl,
  readAppIcon,
  resolveInstallationId,
  resolveWorkbenchConfig,
  selectWorkbenchAppId,
  summarizeConfig,
  toWorkbenchPayload,
} from '@sanity/workbench-cli/deploy'
import {c as createTar} from 'tar'

import {isOrganizationOnDashboard2} from '../../services/organizations.js'
import {
  createDeployment,
  updateUserApplication,
  type UserApplication,
  type UserApplicationResolved,
} from '../../services/userApplications.js'
import {getAppId} from '../../util/appId.js'
import {runStep} from '../../util/checks.js'
import {EXTERNAL_APP_NOT_SUPPORTED, NO_ORGANIZATION_ID} from '../../util/errorMessages.js'
import {pluralize} from '../../util/pluralize.js'
import {buildApp} from '../build/buildApp.js'
import {
  applyAspectSync,
  type AspectSyncPlan,
  planAspectSync,
} from '../media/aspectSync/syncAspects.js'
import {checkBlueprintManaged} from './blueprintManaged.js'
import {createUserApplication} from './createUserApplication.js'
import {
  checkAppId,
  checkAppTarget,
  checkAutoUpdates,
  checkBuild,
  checkPackageVersion,
  type DeployCheckReporter,
  verifyOutputDir,
} from './deployChecks.js'
import {deployDebug} from './deployDebug.js'
import {listDeploymentFiles, reportInterfaces} from './deploymentPlan.js'
import {type DeployPayload, type DeployResult, runDeploy} from './deployRunner.js'
import {findUserApplication} from './findUserApplication.js'
import {type DeployAppOptions} from './types.js'

const APP_PACKAGE = '@sanity/sdk-react'
const UPGRADE_GUIDE_URL = 'https://www.sanity.io/docs/dashboard-beta/migrate-an-app-sdk-app'

export function deployApp(options: DeployAppOptions): Promise<void> {
  return runDeploy(options, {
    listFiles: ({projectRoot, sourceDir}) => listDeploymentFiles(sourceDir, projectRoot.directory),
    run: runAppDeployment,
    type: 'coreApp',
  })
}

/** Validates the deploy, syncs the title from the manifest, and ships the build. */
async function runAppDeployment(
  options: DeployAppOptions,
  reporter: DeployCheckReporter,
): Promise<DeployResult | void> {
  const {cliConfig, flags, output, sourceDir} = options
  const workDir = options.projectRoot.directory
  const organizationId = cliConfig.app?.organizationId
  const appId = getAppId(cliConfig)
  const workbench = getWorkbench(cliConfig)
  // A config (the Media Library) is not an app — it resolves through its own
  // brand and persists to the org's installation instead of hosting an application.
  const config = resolveWorkbenchConfig(cliConfig)
  const dryRun = !!flags['dry-run']

  const deployConfigOnly = !!config
  const deployApplication = !config && (!workbench || workbench.hasInterfaces)
  const hasAppView = resolveAppEntry(cliConfig.app) !== undefined

  const appTitle = workbench ? flags.title?.trim() || workbench.title : ''

  // A federated app with no entry, view or service would ship a remote with
  // nothing to load — reported first so it fails before any prompt or API call.
  if (workbench) {
    try {
      workbench.assertDeployable()
    } catch (err) {
      reporter.report({
        exitCode: exitCodes.USAGE_ERROR,
        message: getErrorMessage(err),
        solution: 'Declare at least one entry, view, or service in the app',
        status: 'fail',
      })
    }
  }

  // A config with no fields would overwrite the org's live config with an empty
  // snapshot, so block it here — same "nothing to deploy" gate an app gets.
  if (config?.appType === 'media-library' && config.fields.length === 0) {
    reporter.report({
      exitCode: exitCodes.USAGE_ERROR,
      message: 'Nothing to deploy: the media library config declares no fields.',
      solution: 'Add at least one field to the media library config',
      status: 'fail',
    })
  }

  const isAutoUpdating = checkAutoUpdates(reporter, {cliConfig, flags})

  // An application ships the SDK runtime; a media-library config needs `sanity`.
  let version: string | null = null
  if (deployApplication) {
    version = await checkPackageVersion(reporter, {moduleName: APP_PACKAGE, workDir})
  } else if (deployConfigOnly) {
    version = await checkPackageVersion(reporter, {moduleName: 'sanity', workDir})
  }

  reporter.report(
    organizationId
      ? {message: `Organization: ${organizationId}`, status: 'pass'}
      : {
          message: NO_ORGANIZATION_ID,
          solution: 'Add `app.organizationId` to sanity.cli.ts',
          status: 'fail',
        },
  )

  checkAppId(reporter, {cliConfig})

  await checkBlueprintManaged(reporter, {kind: 'coreApp', projectRootDir: workDir})

  // Every Dashboard URL below is built on the org's host slug (`--json` included); the
  // deployer lookup overlaps the build.
  const organization =
    (workbench || config) && organizationId ? fetchOrganizationSummary(organizationId) : undefined
  const summaryDetails =
    organization && organizationId
      ? fetchDeploySummaryDetails(organizationId, organization)
      : undefined
  const orgOnDashboard2 =
    deployApplication && !workbench && !dryRun && organizationId
      ? isOrganizationOnDashboard2(organizationId).catch((err) => {
          deployDebug('Error reading the Dashboard 2 organization preference', err)
          return false
        })
      : undefined

  let application: UserApplicationResolved | null = null
  let appCreated = false
  let workbenchApp: object | undefined
  let targetAppId = appId
  if (flags.external) {
    reporter.report({
      message: EXTERNAL_APP_NOT_SUPPORTED,
      solution: 'Remove the --external flag — apps deploy to Sanity hosting',
      status: 'fail',
    })
  } else if (deployApplication && workbench) {
    targetAppId = await selectWorkbenchAppId({appId, flags, organizationId, type: 'coreApp'})
    workbenchApp = (
      await checkAppTarget(reporter, {
        appId: targetAppId,
        hasAppView,
        hostSlug: (await organization)?.hostSlug,
        isWorkbenchApp: true,
        organizationId,
        slug: workbench.slug,
        title: appTitle,
      })
    )?.application

    if (targetAppId) {
      await confirmDashboard2Replacement({
        applicationId: targetAppId,
        output,
        warn: (message) => reporter.report({message, status: 'warn'}),
        yes: flags.yes,
      })
    }
  } else if (deployApplication) {
    ;({application, created: appCreated} = await resolveAppApplication(options, {dryRun, reporter}))
  }

  // A first deploy mints the app id and the build inlines it; --no-build would
  // ship an existing bundle carrying a different id, so it can't be a first deploy.
  if (deployApplication && workbench && !appId && !flags.external && !flags.build) {
    reporter.report({
      exitCode: exitCodes.USAGE_ERROR,
      message: 'A first deploy cannot skip the build (--no-build)',
      solution: 'Drop --no-build so the new application id is inlined into the build',
      status: 'fail',
    })
  }

  // Read up front so a bad icon path fails before we create or build.
  const appIcon =
    !dryRun && workbench?.icon ? await readAppIcon(workDir, workbench.icon) : undefined

  const startedAt = Date.now()

  // Create the app before the build so the bundle carries its real id. A
  // redeploy already has it from `deployment.appId`; a dry run skips creation.
  let applicationId = targetAppId
  let applicationCreated = false
  let rollbackApp: (() => Promise<void>) | undefined
  if (!dryRun && deployApplication && workbench && organizationId && !applicationId) {
    const created = await createCoreApp({
      isSingleton: workbench.isSingleton,
      name: workbench.name,
      organizationId,
      slug: workbench.slug,
      title: appTitle,
      visibility: workbench.visibility,
    })
    workbenchApp = created.application
    applicationId = created.application.id
    rollbackApp = created.rollback
    applicationCreated = true
  }

  // A record created above is stranded at its slug (and blocks retries) if any
  // step before it fully deploys fails, so undo the creation on failure.
  try {
    const built = await checkBuild(reporter, {
      build: () =>
        buildApp({
          applicationId: workbench ? applicationId : undefined,
          autoUpdatesEnabled: isAutoUpdating,
          calledFromDeploy: true,
          cliConfig,
          flags,
          outDir: sourceDir,
          output,
          workDir,
        }),
      skipReason: flags.build
        ? undefined
        : 'Build skipped (--no-build) — validating existing output directory',
      successMessage: 'App built',
    })

    // A federated build has already read its manifest; anything else verifies the directory.
    const mfManifest =
      built?.mfManifest ??
      (await verifyOutputDir({
        isWorkbenchApp: workbench !== null || config !== null,
        reporter,
        sourceDir,
      }))

    // Workbench apps and configs ship a federation remote and don't read the
    // core-app manifest; only plain core-apps do. Manifests aren't strictly
    // essential, so a failure warns and continues.
    let manifest: CoreAppManifest | undefined
    if (!workbench && !config) {
      try {
        manifest = await extractCoreAppManifest({workDir})
      } catch (err) {
        deployDebug('Error extracting app manifest', err)
        reporter.report({
          message: `Error extracting app manifest: ${getErrorMessage(err)}`,
          status: 'warn',
        })
      }
    }

    // Resolve the installation in both modes so the report — dry-run and real —
    // shows whether the config is deployable; a missing one fails the deploy here.
    let installationId: string | undefined
    let configSummary: string | undefined
    const configAppType = config?.appType
    if (deployConfigOnly && organizationId && config && configAppType) {
      installationId = await resolveInstallationId({appType: configAppType, organizationId})
      configSummary = summarizeConfig(config)
      reporter.report(
        installationId
          ? {message: configSummary, status: 'pass'}
          : {
              exitCode: exitCodes.USAGE_ERROR,
              message: `No active "${configAppType}" installation for organization "${organizationId}"`,
              solution:
                'Install the Media Library for the organization before deploying its config',
              status: 'fail',
            },
      )
    }

    // Plan the aspect-document sync in both modes, so the report — dry-run and
    // real — shows what the sync will write and, prominently, what it will
    // delete, before anything mutates. Gated on a resolved installation: when
    // that check failed, a real run already exited and a dry run has reported
    // the config as undeployable.
    let aspectSyncPlan: AspectSyncPlan | undefined
    // Gated on the `appType` discriminator, not the mere presence of a config:
    // `ConfigSchema` is a union built to grow, and a future config type must
    // not inherit the media-library aspect sync — and its deletions — by
    // default.
    if (config?.appType === 'media-library' && organizationId && installationId) {
      // runStep so an unexpected throw (network, API) becomes a fail check:
      // a real run exits, a dry run records it and keeps reporting.
      const planned = await runStep(reporter, {
        debug: deployDebug,
        formatError: (err) => `Planning the aspect-document sync failed: ${getErrorMessage(err)}`,
        name: 'aspect sync plan',
        work: () =>
          planAspectSync({
            fields: config.fields,
            mediaLibraryId: flags['media-library-id'],
            organizationId,
            workDir,
          }),
      })
      if (planned && 'failure' in planned) {
        reporter.report({
          exitCode: planned.failure.exitCode,
          message: planned.failure.message,
          solution: planned.failure.solution,
          status: 'fail',
        })
      } else if (planned) {
        aspectSyncPlan = planned.plan
        reportAspectSyncPlan(reporter, aspectSyncPlan)
      }
    }

    const interfaces = deployApplication && workbench ? reportInterfaces(reporter, workbench) : null

    // Applied after the app is live (see below) so a failed deploy never leaves
    // the org's installation config without its application.
    const deployApplicationConfig = async (): Promise<void> => {
      if (installationId && configAppType && organizationId) {
        await deployConfig({appType: configAppType, installationId, sourceDir})
      }
    }

    const payload: DeployPayload = {
      appId: appId ?? null,
      isAutoUpdating,
      ...(organizationId ? {organizationId} : {}),
      type: 'coreApp',
      version,
      ...toWorkbenchPayload(workbench, {config: configSummary, interfaces, title: appTitle}),
      ...(configSummary ? {config: configSummary} : {}),
      ...(aspectSyncPlan
        ? {
            aspectSync: {
              deleteIds: aspectSyncPlan.staleIds,
              mediaLibraryId: aspectSyncPlan.mediaLibraryId,
              upsertIds: aspectSyncPlan.documents.map((document) => document._id),
            },
          }
        : {}),
    }

    // Dry run stops here — everything below mutates.
    if (dryRun) return {application: null, payload}

    // Deleting stored definitions is the destructive part of a config deploy,
    // so an interactive run confirms it before anything mutates. Unattended
    // runs (--yes; forced in CI) proceed — the config is the source of truth
    // and the dry-run report lists the deletions.
    if (aspectSyncPlan && aspectSyncPlan.staleIds.length > 0 && !flags.yes) {
      const staleCount = aspectSyncPlan.staleIds.length
      const proceed = await confirm({
        default: false,
        message:
          `Delete ${staleCount} stored aspect ${pluralize('definition', staleCount)} with no ` +
          `matching config field (${aspectSyncPlan.staleIds.join(', ')})?`,
      })
      if (!proceed) {
        output.error('Deploy cancelled — the stored aspect definitions are unchanged.', {
          exit: exitCodes.USER_ABORT,
        })
      }
    }

    // A config-only singleton ships no application, only its config.
    if (!deployApplication) {
      await deployApplicationConfig()
      if (aspectSyncPlan) {
        await runAspectSync(aspectSyncPlan, output)
      }
      if (installationId && version && organizationId) {
        const {organizationName = null, userName = null} = (await summaryDetails) ?? {}
        output.log(
          formatDeploySummary({
            created: false,
            durationMs: Date.now() - startedAt,
            organizationId,
            organizationName,
            title: 'Media Library configuration',
            type: 'config',
            url: getWorkbenchUrl(organizationId, (await organization)?.hostSlug),
            userName,
          }),
        )
        return {
          application: null,
          deployedBy: userName,
          installationId,
          organizationName,
          payload,
        }
      }
      return
    }

    // A real deploy already exited on a version-resolution failure; this narrows the type.
    if (!version) return

    // The app was created (or resolved from `deployment.appId`) before the build,
    // so this only ships the deployment; plain coreApps use user-applications below.
    if (workbench && organizationId && applicationId) {
      if (!mfManifest) throw new Error('The federated build produced no manifest.')
      await deployWorkbenchApp({
        app: cliConfig.app,
        applicationId,
        icon: appIcon,
        isApp: true,
        isAutoUpdating,
        mfManifest,
        // Once the deployment is live, a metadata-sync or later config failure
        // must not delete the app.
        onDeployed: () => {
          rollbackApp = undefined
        },
        slug: workbench.slug,
        sourceDir,
        title: appTitle,
        version,
        visibility: workbench.visibility,
        workDir,
      })
      await deployApplicationConfig()
      const hostSlug = (await organization)?.hostSlug
      const url = hasAppView
        ? getApplicationUrl(
            {id: applicationId, organizationId, slug: workbench.slug, type: 'coreApp'},
            hostSlug,
          )
        : getWorkbenchUrl(organizationId, hostSlug)
      const durationMs = Date.now() - startedAt
      const {organizationName = null, userName = null} = (await summaryDetails) ?? {}
      output.log(
        formatDeploySummary({
          applicationId,
          created: applicationCreated,
          durationMs,
          organizationId,
          organizationName,
          showAppIdHint: !appId,
          title: appTitle,
          type: 'coreApp',
          url,
          userName,
        }),
      )
      return {
        action: applicationCreated ? 'create' : 'update',
        application: workbenchApp ?? null,
        deployedBy: userName,
        organizationName,
        payload,
        url,
      }
    }

    // A real deploy has already exited if anything failed; landing here without a
    // resolved application means the deploy target was never resolved.
    if (!application) return

    application = await syncApplicationMetadata({
      application,
      manifest,
      output,
      visibility: cliConfig.app?.visibility,
    })
    await shipAppDeployment({application, isAutoUpdating, manifest, sourceDir, version})
    logAppDeployed({
      applicationId: application.id,
      cliConfig,
      created: appCreated,
      createRequested: flags.create,
      organizationId: application.organizationId,
      output,
      title: application.title,
    })

    if (await orgOnDashboard2) {
      output.log(
        `\n${styleText(['bold', 'magenta'], `Upgrade available for ${application.title || application.id}`)}\n` +
          'Upgrade this app for better integration with the new dashboard experience and smoother navigation between apps. Upgraded apps can be added as shortcuts on your homepage. The app keeps its ID and slug.\n' +
          `To upgrade, move your config to defineApplication and run sanity deploy. Guide: ${UPGRADE_GUIDE_URL}`,
      )
    }

    return {
      action: appCreated ? 'create' : 'update',
      application,
      payload,
      url: getCoreAppUrl(application.organizationId, application.id),
    }
  } catch (err) {
    await rollbackApp?.()
    throw err
  }
}

/**
 * Reports the planned aspect-document sync: the upserts as a pass, stripped
 * non-serializable values and custom validation as information, validation
 * that could not be stored or would be removed as a warning, and —
 * prominently, as a warning —
 * the stored definitions the sync will delete because no config field matches
 * them. Deploy is a mirror: the config owns the library's aspect namespace.
 */
export function reportAspectSyncPlan(reporter: DeployCheckReporter, plan: AspectSyncPlan): void {
  const upserts = plan.documents.length
  reporter.report({
    message: `Will sync ${upserts} aspect ${pluralize('definition', upserts)} to media library ${plan.mediaLibraryId}`,
    status: 'pass',
  })

  const strippedFields = Object.entries(plan.strippedByField)
  if (strippedFields.length > 0) {
    // Expected for fields with custom inputs, validation callbacks, or
    // initial-value resolvers: the live config keeps those capabilities, only
    // the stored mirror (read by Studio plugin mode and the dashboard) omits
    // them. Reported so the capability gap is explicit, but not a warning.
    const details = strippedFields
      .map(([name, paths]) => `${name} (${paths.join(', ')})`)
      .join('; ')
    reporter.report({
      message: `Stored definitions omit non-serializable values: ${details}`,
      status: 'pass',
    })
  }

  // Built-in rules are stored with each definition and enforced by readers
  // that never run config code; custom callbacks are stored as markers only.
  const notEvaluatedFields = Object.values(plan.notEvaluatedRulesByField).flat()
  if (notEvaluatedFields.length > 0) {
    reporter.report({
      message: `Custom or context-dependent validation is stored as not evaluated outside the Media Library app: ${notEvaluatedFields.join(', ')}`,
      status: 'pass',
    })
  }

  const removedRuleFields = Object.values(plan.removedRulesByField).flat()
  if (removedRuleFields.length > 0) {
    reporter.report({
      message: `Will remove stored validation rules that the config no longer declares: ${removedRuleFields.join(', ')}`,
      solution:
        'If the rules should still apply, add them back to the field validation before deploying. ' +
        '`sanity media pull-aspects` does not generate validation',
      status: 'warn',
    })
  }

  const validationErrors = Object.entries(plan.validationErrorsByField)
  if (validationErrors.length > 0) {
    reporter.report({
      message: `Validation rules could not be stored for ${validationErrors.map(([name, error]) => `${name} (${error})`).join('; ')}`,
      solution:
        'The definitions still sync without stored validation, replacing any rules stored before, ' +
        'so their validation is only enforced in the Media Library app',
      status: 'warn',
    })
  }

  if (plan.staleIds.length > 0) {
    reporter.report({
      message: `Will delete ${plan.staleIds.length} stored aspect ${pluralize('definition', plan.staleIds.length)} with no matching config field: ${plan.staleIds.join(', ')}`,
      solution:
        'Definitions only — aspects.<name> values on assets stay put and resurface if a matching ' +
        'field is added back. To keep a definition, declare a matching field in sanity.cli.ts ' +
        '(generate one with `sanity media pull-aspects`)',
      status: 'warn',
    })
  }
}

/**
 * Applies the planned sync after the config itself deployed. A failure here
 * leaves the config live but the stored mirror stale, so the error says so
 * and points at the retry (deploys are idempotent).
 */
async function runAspectSync(
  plan: AspectSyncPlan,
  output: DeployAppOptions['output'],
): Promise<void> {
  try {
    await applyAspectSync(plan)
  } catch (err) {
    throw new Error(
      `The config deployed, but syncing its aspect documents to media library ${plan.mediaLibraryId} failed: ${getErrorMessage(err)}\nRun \`sanity deploy\` again to retry the sync.`,
      {cause: err},
    )
  }
  const deleted =
    plan.staleIds.length > 0
      ? ` (deleted ${plan.staleIds.length} stale ${pluralize('definition', plan.staleIds.length)})`
      : ''
  output.log(
    `Synced ${plan.documents.length} aspect ${pluralize('definition', plan.documents.length)} to media library ${plan.mediaLibraryId}${deleted}`,
  )
}

/**
 * Finds the application a real deploy targets, creating one when none is
 * configured. A dry run resolves and reports the target read-only instead.
 */
async function resolveAppApplication(
  options: DeployAppOptions,
  {dryRun, reporter}: {dryRun: boolean; reporter: DeployCheckReporter},
): Promise<{application: UserApplicationResolved | null; created: boolean}> {
  const {cliConfig, flags, output} = options
  const organizationId = cliConfig.app?.organizationId ?? ''
  // Create name from --title or `app.title` config; blank falls back to the prompt
  const title = flags.title?.trim() || cliConfig.app?.title?.trim() || undefined

  if (dryRun) {
    await checkAppTarget(reporter, {
      appId: getAppId(cliConfig),
      create: flags.create,
      organizationId,
      title,
    })
    return {application: null, created: false}
  }

  let application = await findUserApplication({
    cliConfig,
    create: flags.create,
    organizationId,
    output,
    title,
    unattended: !!flags.yes,
  })
  deployDebug('User application found', application)

  if (!application) {
    deployDebug('No user application found. Creating a new one')
    application = await createUserApplication(organizationId, title, cliConfig.app?.visibility)
    deployDebug('User application created', application)
    return {application, created: true}
  }

  return {application, created: false}
}

/**
 * Syncs application metadata on redeploy when it has changed: the title from the
 * manifest and the dashboard visibility from config. Sends a single PATCH with
 * only the changed fields, and skips the request entirely when nothing changed.
 */
export async function syncApplicationMetadata({
  application,
  manifest,
  output,
  visibility,
}: {
  application: UserApplicationResolved
  manifest: CoreAppManifest | undefined
  output: DeployAppOptions['output']
  visibility: AppVisibility | undefined
}): Promise<UserApplicationResolved> {
  const titleUpdate = resolveTitleUpdate(manifest, application)
  // Treat an unset server value as `default` so a config of `default` is a no-op.
  const visibilityChanged =
    visibility !== undefined && visibility !== (application.dashboardStatus ?? 'default')

  if (!titleUpdate && !visibilityChanged) return application

  if (titleUpdate) {
    deployDebug('Updating application title from manifest', titleUpdate)
    output.log(
      titleUpdate.from
        ? `Updating title from "${titleUpdate.from}" to "${titleUpdate.to}"`
        : `Setting application title to "${titleUpdate.to}"`,
    )
  }
  if (visibilityChanged) {
    output.log(`Setting dashboard visibility to "${visibility}"`)
  }

  const spin = spinner('Updating application').start()
  try {
    const updated = await updateUserApplication({
      applicationId: application.id,
      appType: 'coreApp',
      body: {
        ...(titleUpdate ? {title: titleUpdate.to} : {}),
        ...(visibilityChanged ? {dashboardStatus: visibility} : {}),
      },
    })
    spin.succeed()
    return updated
  } catch (err) {
    spin.fail()
    const message = getErrorMessage(err)
    deployDebug('Error updating application metadata', {message})
    output.logDiagnostic(`Warning: Error updating application metadata: ${message}`)
    return application
  }
}

async function shipAppDeployment({
  application,
  isAutoUpdating,
  manifest,
  sourceDir,
  version,
}: {
  application: UserApplication
  isAutoUpdating: boolean
  manifest: CoreAppManifest | undefined
  sourceDir: string
  version: string
}): Promise<void> {
  const tarball = nodeReadableFromWeb(
    createTar({cwd: dirname(sourceDir), gzip: true}, [basename(sourceDir)]),
  )

  const spin = spinner('Deploying...').start()
  try {
    await createDeployment({
      applicationId: application.id,
      isApp: true,
      isAutoUpdating,
      manifest,
      tarball,
      version,
    })
  } catch (error) {
    spin.clear()
    throw error
  }
  spin.succeed()
}

export function logAppDeployed({
  applicationId,
  cliConfig,
  created,
  createRequested = false,
  organizationId,
  output,
  title,
}: {
  applicationId: string
  cliConfig: DeployAppOptions['cliConfig']
  created: boolean
  createRequested?: boolean
  organizationId: string
  output: DeployAppOptions['output']
  title: string | null
}): void {
  const url = getCoreAppUrl(organizationId, applicationId)
  const named = title ? ` — "${title}"` : ''
  output.log(`\nSuccess! Application deployed to ${styleText('cyan', url)}${named}`)
  output.log(created ? 'Created a new application.' : 'Updated the existing application.')

  if (getAppId(cliConfig)) return

  output.log(`\n════ ${styleText('bold', 'Next step:')} ════`)
  if (created) {
    output.log(
      styleText(
        'yellow',
        createRequested
          ? '\nSave `deployment.appId` and omit --create on later deploys to update this application.'
          : '\nSave `deployment.appId` to update this application on later deploys.',
      ),
    )
  }
  output.log(
    styleText('bold', '\nAdd the deployment.appId to your sanity.cli.js or sanity.cli.ts file:'),
  )
  output.log(`
${styleText(
  'dim',
  `app: {
  // your application config here…
}`,
)},
${styleText(
  ['bold', 'green'],
  `deployment: {
  appId: '${applicationId}',
}\n`,
)}`)
}
