import {existsSync} from 'node:fs'
import path from 'node:path'
import {styleText} from 'node:util'

import {
  exitCodes,
  type SanityOrgUser,
  subdebug,
  type TelemetryUserProperties,
} from '@sanity/cli-core'
import {logSymbols, spinner} from '@sanity/cli-core/ux'
import {checkBlueprintDestination} from '@sanity/cli-setup'
import {type TelemetryTrace} from '@sanity/telemetry'
import {type Framework, frameworks} from '@vercel/frameworks'
import deburr from 'lodash-es/deburr.js'

import {promptForConfigFiles} from '../../prompts/init/nextjs.js'
import {getCliUser} from '../../services/user.js'
import {CLIInitStepCompleted, type InitStepResult} from '../../telemetry/init.telemetry.js'
import {detectFrameworkRecord} from '../../util/detectFramework.js'
import {formatCliErrorMessages} from '../../util/formatCliErrorMessages.js'
import {getProjectDefaults} from '../../util/getProjectDefaults.js'
import {validateSession} from '../auth/ensureAuthenticated.js'
import {getProviderName, getUserDisplayName} from '../auth/getProviderName.js'
import {login} from '../auth/login/login.js'
import {LOGIN_REQUIRED_MESSAGE} from '../auth/login/loginInstructions.js'
import {detectAvailableEditors} from '../mcp/detectAvailableEditors.js'
import {setupMCP} from '../mcp/setupMCP.js'
import {setupSkills} from '../skills/setupSkills.js'
import {checkNextJsReactCompatibility} from './checkNextJsReactCompatibility.js'
import {determineAppTemplate} from './determineAppTemplate.js'
import {determineMediaLibraryTemplate} from './determineMediaLibraryTemplate.js'
import {createOrAppendEnvVars} from './env/createOrAppendEnvVars.js'
import {isInPlaceFramework} from './frameworkScaffolds/index.js'
import {initApp} from './initApp.js'
import {initBlueprint} from './initBlueprint.js'
import {InitError} from './initError.js'
import {flagOrDefault, shouldPrompt, writeStagingEnvIfNeeded} from './initHelpers.js'
import {initInPlaceStudio} from './initInPlaceStudio.js'
import {initStudio} from './initStudio.js'
import {getPlan} from './plan/getPlan.js'
import {createProjectFromName} from './project/createProjectFromName.js'
import {getProjectDetails} from './project/getProjectDetails.js'
import {getProjectOutputPath} from './project/getProjectOutputPath.js'
import {checkIsRemoteTemplate, getGitHubRepoInfo, type RepoInfo} from './remoteTemplate.js'
import {type InitContext, type InitOptions} from './types.js'

const debug = subdebug('init')

export async function initAction(options: InitOptions, context: InitContext) {
  const {output, workDir} = context

  if (options.argType) {
    throw new InitError(
      options.argType === 'plugin'
        ? 'Initializing plugins through the CLI is no longer supported'
        : `Unknown init type "${options.argType}"`,
      1,
    )
  }

  const trace = context.telemetry.trace(CLIInitStepCompleted)

  if (options.reconfigure) {
    throw new InitError('--reconfigure is deprecated - manual configuration is now required', 1)
  }

  // The Studio's packages and scripts go in package.json, so the opt-in flag
  // cannot run in a folder that does not have one.
  if (options.inPlaceStudio && !existsSync(path.join(workDir, 'package.json'))) {
    throw new InitError(
      "Couldn't add a Studio to this folder: no package.json found. Run this command from a project folder.",
      1,
    )
  }

  // Media Library config templates ride the app init flow end to end:
  // organization-only project details, app unattended-flag rules, `initApp`.
  // Template-shape differences are handled downstream (bootstrapLocalTemplate
  // and initApp check `determineMediaLibraryTemplate` themselves).
  const isMediaLibraryTemplate = options.template
    ? determineMediaLibraryTemplate(options.template)
    : false

  // That template ignores project flags outright (getProjectDetails warns), so
  // the pair is not the move-a-project contradiction this guard is about.
  if (options.project && options.organization && !isMediaLibraryTemplate) {
    throw new InitError(
      'You have specified both a project and an organization. To move a project to an organization please visit https://www.sanity.io/manage',
      1,
    )
  }

  const defaultConfig = options.datasetDefault
  let showDefaultConfigPrompt = !defaultConfig
  if (options.dataset || options.visibility || options.datasetDefault || options.unattended) {
    showDefaultConfigPrompt = false
  }

  const detectedFramework = await detectFrameworkRecord({
    frameworkList: frameworks as readonly Framework[],
    rootPath: workDir,
  })
  const isNextJs = detectedFramework?.slug === 'nextjs'
  // `--[no-]in-place-studio` is explicit when passed. Otherwise documented
  // frameworks get the Studio in this folder. `--env` and templates this flow
  // cannot scaffold keep their own init mode.
  const inPlaceFramework =
    options.inPlaceStudio ??
    (isInPlaceFramework(detectedFramework, workDir) &&
      !options.env &&
      isInPlaceStudioTemplate(options.template))
  const isBlueprint = options.withBlueprints === true
  if (isBlueprint && (options.outputPath || options.unattended)) {
    checkBlueprintDestination(options.outputPath || workDir)
  }

  let remoteTemplateInfo: RepoInfo | undefined
  if (options.template && checkIsRemoteTemplate(options.template)) {
    remoteTemplateInfo = await getGitHubRepoInfo(options.template, options.templateToken)
  }

  // Warned before any setup so the user can cancel. Remote templates ship their
  // own `sanity.cli.*`, so there is nothing to swap.
  if (options.dashboard && remoteTemplateInfo) {
    output.warn('--dashboard is ignored for remote templates')
  }

  if (detectedFramework && detectedFramework.slug !== 'sanity' && remoteTemplateInfo) {
    throw new InitError(
      `A remote template cannot be used with a detected framework. Detected: ${detectedFramework.name}`,
      1,
    )
  }

  const isAppTemplate = options.template
    ? determineAppTemplate(options.template) || isMediaLibraryTemplate
    : false

  // A config app persists to the org's installation, not to a dashboard
  // workbench, so `createMediaLibraryCliConfig` has no slot for --dashboard.
  // Warned rather than silently dropped (same courtesy as remote templates).
  if (options.dashboard && isMediaLibraryTemplate) {
    output.warn('--dashboard is ignored for the media-library-config template')
  }

  if (options.unattended) {
    checkFlagsInUnattendedMode(options, {
      isAppTemplate,
      isMediaLibraryTemplate,
      useCurrentPath: inPlaceFramework || isNextJs || isBlueprint,
    })
  }

  trace.start()
  trace.log({
    flags: {
      bare: options.bare,
      coupon: Boolean(options.coupon),
      defaultConfig,
      env: Boolean(options.env),
      git: typeof options.git === 'string',
      plan: options.projectPlan,
      reconfigure: options.reconfigure,
      unattended: options.unattended,
    },
    step: 'start',
  })

  if (isBlueprint) {
    output.log('Setting up a Blueprint')
  }

  const planId = await getPlan(options, output, trace)

  let envFilenameDefault = '.env'
  if (detectedFramework && detectedFramework.slug === 'nextjs') {
    envFilenameDefault = '.env.local'
  }
  const envFilename = typeof options.env === 'string' ? options.env : envFilenameDefault

  const {user} = await ensureAuthenticated(options, output, trace)
  await context.onAuthenticated?.()
  if (!isAppTemplate) {
    output.log(`${logSymbols.success} Fetching existing projects`)
    output.log('')
  }

  let newProject: string | undefined
  // A media-library config records only the organization; creating a project
  // from --project-name here would be a throwaway side effect.
  if (options.projectName && isMediaLibraryTemplate) {
    output.warn(
      '--project-name is ignored for the media-library-config template — it only records the organization.',
    )
  }
  if (options.projectName && !isMediaLibraryTemplate) {
    newProject = await createProjectFromName({
      coupon: options.coupon,
      createProjectName: options.projectName,
      dataset: options.dataset,
      organization: options.organization,
      planId,
      user,
      visibility: options.visibility,
    })
  }

  const {datasetName, displayName, isFirstProject, organizationId, projectId} =
    await getProjectDetails({
      coupon: options.coupon,
      dataset: options.dataset,
      datasetDefault: options.datasetDefault,
      isAppTemplate,
      isMediaLibraryTemplate,
      newProject,
      organization: options.organization,
      output,
      planId,
      project: options.project,
      showDefaultConfigPrompt,
      trace,
      unattended: options.unattended,
      user,
      visibility: options.visibility,
    })

  if (options.bare) {
    output.log(`${logSymbols.success} Below are your project details`)
    output.log('')
    output.log(`Project ID: ${styleText('cyan', projectId)}`)
    output.log(`Dataset: ${styleText('cyan', datasetName)}`)
    output.log(
      `\nYou can find your project on Sanity Manage — https://www.sanity.io/manage/project/${projectId}\n`,
    )
    trace.complete()
    return
  }

  if (isBlueprint) {
    const outputPath = await getProjectOutputPath({
      initFramework: false,
      outputPath: options.outputPath,
      sluggedName: projectId,
      unattended: options.unattended,
      useEnv: false,
      workDir,
    })
    const result = await initBlueprint({datasetName, output, outputPath, projectId})
    trace.complete()
    return result
  }

  // Detect editors once, then share the result with MCP and skills setup so
  // we don't pay the detection cost (filesystem probes + CLI execa calls) twice.
  const detectedEditors =
    options.mcpMode === 'skip' && options.skillsMode === 'skip'
      ? []
      : await detectAvailableEditors()

  const mcpResult = await setupMCP({
    editors: detectedEditors,
    mode: options.mcpMode,
    output,
    skillsMode: options.skillsMode,
  })

  trace.log({
    configuredEditors: mcpResult.configuredEditors,
    detectedEditors: mcpResult.detectedEditors,
    skipped: mcpResult.skipped,
    step: 'mcpSetup',
  })
  if (mcpResult.error) {
    trace.error(mcpResult.error)
  }
  const mcpConfigured = mcpResult.configuredEditors

  async function installSkills(): Promise<void> {
    if (mcpResult.skillsToInstall.length === 0) return
    try {
      const skillsResult = await setupSkills({
        agents: mcpResult.skillsToInstall,
        output,
      })
      trace.log({
        installedAgents: skillsResult.installedAgents,
        skipped: skillsResult.skipped,
        step: 'skillsSetup',
      })
      if (skillsResult.error) {
        trace.error(skillsResult.error)
      }
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error))
      debug('Unexpected error from setupSkills %O', err)
      output.warn(`Could not install Sanity agent skills: ${err.message}`)
      trace.error(err)
    }
  }

  // Install skills right after the MCP/skills prompt so the progress + result
  // surface in sequence, rather than trailing the studio "Success!" output.
  await installSkills()

  const {alreadyConfiguredEditors} = mcpResult
  if (alreadyConfiguredEditors.length > 0) {
    const label =
      alreadyConfiguredEditors.length === 1
        ? `${alreadyConfiguredEditors[0]} already configured for Sanity MCP`
        : `${alreadyConfiguredEditors.length} editors already configured for Sanity MCP`
    spinner(label).start().succeed()
  }

  // Without an explicit flag, interactive runs in a documented framework ask,
  // and unattended runs add the Studio. `--no-in-place-studio` keeps the separate folder.
  let initInPlace = inPlaceFramework
  if (inPlaceFramework && shouldPrompt(options.unattended, options.inPlaceStudio)) {
    initInPlace = await promptForConfigFiles()
  }

  trace.log({
    detectedFramework: detectedFramework?.name,
    selectedOption: initInPlace ? 'yes' : 'no',
    step: 'useDetectedFramework',
  })

  // The media-library config template skips project selection, so
  // `displayName` is empty and the slug would be too — which would default the
  // output-path prompt to the (usually non-empty) cwd, a default
  // `validateEmptyPath` then refuses. Fall back to the template's own name.
  const sluggedName =
    deburr(displayName.toLowerCase())
      .replaceAll(/\s+/g, '-')
      .replaceAll(/[^a-z0-9-]/g, '') || (isMediaLibraryTemplate ? 'media-library-config' : '')

  const initFramework = initInPlace

  const defaults = await getProjectDefaults({isPlugin: false, workDir})

  const outputPath = await getProjectOutputPath({
    initFramework,
    outputPath: options.outputPath,
    sluggedName,
    unattended: options.unattended,
    useEnv: Boolean(options.env),
    workDir,
  })

  if (isNextJs) {
    await checkNextJsReactCompatibility({
      detectedFramework,
      output,
      outputPath: workDir,
    })
  }

  if (initInPlace) {
    if (options.dashboard) {
      output.warn(
        detectedFramework
          ? `--dashboard is ignored for ${detectedFramework.name} projects`
          : '--dashboard is ignored when adding a Studio to this project',
      )
    }
    if (options.outputPath) {
      output.warn(
        '--output-path is ignored when adding a Studio to this folder. Pass --no-in-place-studio to write the Studio to that path.',
      )
    }
    await initInPlaceStudio({
      datasetName,
      detectedFramework,
      envFilename,
      mcpConfigured,
      options,
      output,
      projectId,
      trace,
      workDir,
    })
    trace.complete()
    return
  }

  if (options.env) {
    await createOrAppendEnvVars({
      envVars: {
        DATASET: datasetName,
        PROJECT_ID: projectId,
      },
      filename: envFilename,
      framework: detectedFramework,
      log: false,
      output,
      outputPath,
    })
    await writeStagingEnvIfNeeded(output, outputPath)
    trace.complete()
    return
  }

  // The Dashboard is opt-in (no prompt): `--dashboard` swaps the scaffolded
  // `sanity.cli.*` over to `defineApplication` — the branded app is the sole
  // Dashboard opt-in.
  const workbench = flagOrDefault(options.dashboard, false)

  const sharedParams = {
    defaults,
    mcpConfigured,
    options,
    organizationId,
    output,
    outputPath,
    remoteTemplateInfo,
    sluggedName,
    trace,
    workbench,
    workDir,
  }

  await (isAppTemplate
    ? initApp({...sharedParams, datasetName, projectId})
    : initStudio({
        ...sharedParams,
        datasetName,
        displayName,
        isFirstProject,
        projectId,
      }))

  trace.complete()
}

/** In-place Studio scaffolds the blog and clean schemas. Other templates keep their own init flow. */
const IN_PLACE_STUDIO_TEMPLATES = new Set(['blog', 'clean'])

function isInPlaceStudioTemplate(template: string | undefined): boolean {
  // No template means the clean/blog prompt, or the clean default when unattended.
  return template === undefined || IN_PLACE_STUDIO_TEMPLATES.has(template)
}

function checkFlagsInUnattendedMode(
  options: InitOptions,
  {
    isAppTemplate,
    isMediaLibraryTemplate,
    useCurrentPath,
  }: {isAppTemplate: boolean; isMediaLibraryTemplate: boolean; useCurrentPath: boolean},
): void {
  debug('Unattended mode, validating required options')

  const errors: string[] = []

  if (isAppTemplate) {
    if (!options.outputPath) {
      errors.push(
        'Output path is required in unattended mode. Pass it with `--output-path <path>`.',
      )
    }

    // The media-library config is organization-only, so project flags can't
    // stand in for --organization the way they can for other app templates.
    if (isMediaLibraryTemplate && !options.organization) {
      errors.push(
        'Organization is required for the media-library-config template in unattended mode. ' +
          'Pass it with `--organization <id>`.',
      )
    } else if (options.projectName && !options.organization) {
      errors.push(
        'Organization is required when creating a project in unattended mode. Pass it with `--organization <id>`.',
      )
    } else if (!options.project && !options.organization) {
      errors.push(
        'Project or organization is required for app templates in unattended mode. ' +
          'Pass `--project <id>` or `--organization <id>`. To create a project, pass ' +
          '`--project-name <name>` with `--organization <id>`.',
      )
    }
  } else {
    if (!useCurrentPath && !options.bare && !options.outputPath) {
      errors.push(
        'Output path is required in unattended mode. Pass it with `--output-path <path>`.',
      )
    }

    if (!options.project && !options.projectName) {
      errors.push(
        'Project is required in unattended mode. Pass it with `--project <id>` or `--project-name <name>`.',
      )
    }

    if (!options.project && !options.organization) {
      errors.push(
        'Organization is required when creating a project in unattended mode. Pass it with `--organization <id>`.',
      )
    }
  }

  if (errors.length > 0) {
    throw new InitError(formatCliErrorMessages(errors), exitCodes.USAGE_ERROR)
  }
}

async function ensureAuthenticated(
  options: InitOptions,
  output: InitContext['output'],
  trace: TelemetryTrace<TelemetryUserProperties, InitStepResult>,
): Promise<{user: SanityOrgUser}> {
  const user = await validateSession()

  if (user) {
    trace.log({alreadyLoggedIn: true, step: 'login'})
    output.log(
      `${logSymbols.success} You are logged in as ${getUserDisplayName(user)} using ${getProviderName(user.provider)}`,
    )
    return {user}
  }

  if (options.unattended) {
    throw new InitError(LOGIN_REQUIRED_MESSAGE, exitCodes.RUNTIME_ERROR)
  }

  trace.log({step: 'login'})
  output.warn(LOGIN_REQUIRED_MESSAGE)

  try {
    await login({
      output,
      telemetry: trace.newContext('login'),
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new InitError(`Login failed: ${message}`, 1)
  }

  const loggedInUser = await getCliUser()

  output.log(
    `${logSymbols.success} You are logged in as ${getUserDisplayName(loggedInUser)} using ${getProviderName(loggedInUser.provider)}`,
  )
  return {user: loggedInUser}
}
