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
import {type MintedProject} from '../../services/mintProject.js'
import {getCliUser} from '../../services/user.js'
import {CLIInitStepCompleted, type InitStepResult} from '../../telemetry/init.telemetry.js'
import {detectFrameworkRecord} from '../../util/detectFramework.js'
import {formatCliErrorMessages} from '../../util/formatCliErrorMessages.js'
import {getProjectDefaults} from '../../util/getProjectDefaults.js'
import {DEFAULT_PROJECT_NAME} from '../../util/mintProjectConstants.js'
import {validateSession} from '../auth/ensureAuthenticated.js'
import {getProviderName, getUserDisplayName} from '../auth/getProviderName.js'
import {login} from '../auth/login/login.js'
import {LOGIN_REQUIRED_MESSAGE} from '../auth/login/loginInstructions.js'
import {detectAvailableEditors} from '../mcp/detectAvailableEditors.js'
import {setupMCP} from '../mcp/setupMCP.js'
import {
  FRONTEND_DIR,
  frontendDevCommand,
  frontendInstallCommand,
  isScaffoldTargetAvailable,
  scaffoldFrontend,
  STUDIO_DIR,
} from '../scaffold/scaffoldProject.js'
import {setupSkills} from '../skills/setupSkills.js'
import {checkNextJsReactCompatibility} from './checkNextJsReactCompatibility.js'
import {determineAppTemplate} from './determineAppTemplate.js'
import {determineMediaLibraryTemplate} from './determineMediaLibraryTemplate.js'
import {createOrAppendEnvVars} from './env/createOrAppendEnvVars.js'
import {initApp} from './initApp.js'
import {initBlueprint} from './initBlueprint.js'
import {InitError} from './initError.js'
import {flagOrDefault, shouldPrompt, writeStagingEnvIfNeeded} from './initHelpers.js'
import {initNextJs} from './initNextJs.js'
import {initStudio} from './initStudio.js'
import {toNewProjectResult} from './newProjectResult.js'
import {getPlan} from './plan/getPlan.js'
import {createProjectFromName} from './project/createProjectFromName.js'
import {getProjectDetails} from './project/getProjectDetails.js'
import {getProjectOutputPath} from './project/getProjectOutputPath.js'
import {
  createTemporaryProject,
  printSkippedProjectNextSteps,
  printTemporaryProjectNextSteps,
  type ProjectSetup,
  promptForProjectSetup,
  promptForTemporaryProjectName,
  writeTemporaryProjectEnv,
} from './project/temporaryProject.js'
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
  // The paired layout always puts the Studio in its own directory, never inside the app.
  const isNextJs = detectedFramework?.slug === 'nextjs' && !options.withNextjs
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

  // Bare provisioning creates no files, so it also works inside an existing app.
  const temporaryBare = options.bare && options.temporaryProject === true
  const supportsProjectlessSetup =
    !options.requiresAccount &&
    !isAppTemplate &&
    !isBlueprint &&
    (temporaryBare || (!isNextJs && !options.bare)) &&
    !remoteTemplateInfo &&
    !options.env
  if ((options.temporaryProject || options.skipProject) && !supportsProjectlessSetup) {
    throw new InitError(
      `--${options.temporaryProject ? 'temporary-project' : 'skip-project'} only works with built-in Studio templates or temporary project provisioning. Remove account and app options, Blueprints, remote templates and --env.`,
      exitCodes.USAGE_ERROR,
    )
  }

  if (options.withNextjs) {
    if (!detectedFramework && !options.install) {
      throw new InitError(
        'Remove --no-install to create a Next.js website with --with-nextjs.',
        exitCodes.USAGE_ERROR,
      )
    }
    const targets = detectedFramework ? [STUDIO_DIR] : [STUDIO_DIR, FRONTEND_DIR]
    for (const target of targets) {
      if (!(await isScaffoldTargetAvailable(workDir, target))) {
        throw new InitError(
          `Cannot create ./${target}. Choose a directory where ./${target} is empty or does not exist.`,
          exitCodes.USAGE_ERROR,
        )
      }
    }
    // Keep the Studio and website in one parent repository unless --git is explicit.
    options = {...options, git: options.git ?? false, outputPath: path.join(workDir, STUDIO_DIR)}
  }

  if (options.unattended) {
    checkFlagsInUnattendedMode(options, {
      isAppTemplate,
      isMediaLibraryTemplate,
      supportsProjectlessSetup,
      useCurrentPath: isNextJs || isBlueprint,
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

  const auth = await ensureAuthenticated(options, output, trace, {supportsProjectlessSetup})
  if (auth.projectSetup === 'account') await context.onAuthenticated?.()

  let temporaryProject: MintedProject | undefined
  let projectDetails: Awaited<ReturnType<typeof getAccountProjectDetails>>
  if (auth.projectSetup === 'account') {
    projectDetails = await getAccountProjectDetails({
      isAppTemplate,
      isMediaLibraryTemplate,
      options,
      output,
      planId,
      showDefaultConfigPrompt,
      trace,
      user: auth.user,
    })
  } else if (auth.projectSetup === 'temporary') {
    const name =
      options.projectName?.trim() ||
      (options.unattended ? DEFAULT_PROJECT_NAME : await promptForTemporaryProjectName())
    temporaryProject = await createTemporaryProject(name, output, options.outputPath)
    if (options.bare) {
      if (options.json) {
        output.logJson(toNewProjectResult(temporaryProject))
      } else {
        output.log(
          `Find the saved token with \`sanity projects unclaimed --project ${temporaryProject.resourceId}\`.`,
        )
      }
      trace.complete()
      return
    }
    projectDetails = {
      datasetName: temporaryProject.datasetName,
      displayName: name,
      isFirstProject: false,
      projectId: temporaryProject.resourceId,
    }
  } else {
    projectDetails = {
      datasetName: 'production',
      displayName: DEFAULT_PROJECT_NAME,
      isFirstProject: false,
      projectId: '',
    }
  }
  const {datasetName, displayName, isFirstProject, organizationId, projectId} = projectDetails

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

  let initNext = flagOrDefault(options.nextjsAddConfigFiles, false)
  if (isNextJs && shouldPrompt(options.unattended, options.nextjsAddConfigFiles)) {
    initNext = await promptForConfigFiles()
  }

  trace.log({
    detectedFramework: detectedFramework?.name,
    selectedOption: initNext ? 'yes' : 'no',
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

  const initFramework = initNext

  const defaults = await getProjectDefaults({
    isPlugin: false,
    useGit: options.git !== false,
    workDir,
  })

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
      outputPath,
    })
  }

  if (initNext) {
    if (options.dashboard) {
      output.warn('--dashboard is ignored for Next.js projects')
    }
    await initNextJs({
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

  let packageManager
  try {
    packageManager = await (isAppTemplate
      ? initApp({...sharedParams, datasetName, projectId})
      : initStudio({
          ...sharedParams,
          datasetName,
          displayName,
          isFirstProject,
          projectId,
          projectToken: temporaryProject?.token,
        }))
  } catch (err) {
    if (temporaryProject) {
      output.warn(
        `Run \`sanity projects unclaimed --project ${temporaryProject.resourceId}\` to recover the project token.`,
      )
    }
    throw err
  }

  // Write the token after the scaffold's initial Git commit, even with a custom .gitignore.
  if (temporaryProject) {
    await writeTemporaryProjectEnv(outputPath, temporaryProject)
    printTemporaryProjectNextSteps(output, temporaryProject)
    if (options.withNextjs && detectedFramework) {
      output.log(`Kept your existing ${detectedFramework.name} app unchanged.`)
    } else if (options.withNextjs && packageManager) {
      const website = await scaffoldFrontend({
        dataset: datasetName,
        output,
        packageManager,
        projectId,
        studioPath: outputPath,
        workDir,
      })
      if (website.frontendCreationError) {
        throw new InitError(
          `The Studio is ready, but website setup failed. ${website.frontendCreationError}`,
        )
      }
      if (!website.frontendDependenciesInstalled) {
        if (website.frontendDependencyError) output.warn(website.frontendDependencyError)
        output.log(
          `Finish website setup with \`cd ${FRONTEND_DIR} && ${frontendInstallCommand(packageManager)}\`.`,
        )
      }
      output.log(
        `From the project root, start your website with \`cd ${FRONTEND_DIR} && ${frontendDevCommand(packageManager)}\`.`,
      )
    }
  } else if (auth.projectSetup === 'skip') {
    printSkippedProjectNextSteps(output)
  }

  trace.complete()
}

/** Creates or selects a project with the logged-in account, as set by the init flags or prompts. */
async function getAccountProjectDetails({
  isAppTemplate,
  isMediaLibraryTemplate,
  options,
  output,
  planId,
  showDefaultConfigPrompt,
  trace,
  user,
}: {
  isAppTemplate: boolean
  isMediaLibraryTemplate: boolean
  options: InitOptions
  output: InitContext['output']
  planId: string | undefined
  showDefaultConfigPrompt: boolean
  trace: TelemetryTrace<TelemetryUserProperties, InitStepResult>
  user: SanityOrgUser
}) {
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

  return getProjectDetails({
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
}

function checkFlagsInUnattendedMode(
  options: InitOptions,
  {
    isAppTemplate,
    isMediaLibraryTemplate,
    supportsProjectlessSetup,
    useCurrentPath,
  }: {
    isAppTemplate: boolean
    isMediaLibraryTemplate: boolean
    supportsProjectlessSetup: boolean
    useCurrentPath: boolean
  },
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

    const projectless = options.temporaryProject || options.skipProject
    if (!projectless && !options.project && !options.projectName) {
      errors.push(
        'Project is required in unattended mode. Pass `--project <id>`, or `--project-name <name>` ' +
          'with `--organization <id>` to create one.' +
          (supportsProjectlessSetup
            ? ' To set up without an account, pass `--temporary-project` or `--skip-project` instead.'
            : ''),
      )
    } else if (!projectless && options.projectName && !options.organization) {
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
  {supportsProjectlessSetup}: {supportsProjectlessSetup: boolean},
): Promise<
  {projectSetup: 'account'; user: SanityOrgUser} | {projectSetup: Exclude<ProjectSetup, 'account'>}
> {
  // Neither setup needs an account, so don't ask for one.
  if (options.temporaryProject || options.skipProject) {
    const projectSetup = options.temporaryProject ? 'temporary' : 'skip'
    trace.log({selectedOption: projectSetup, step: 'login'})
    return {projectSetup}
  }

  const user = await validateSession()

  if (user) {
    trace.log({alreadyLoggedIn: true, step: 'login'})
    output.log(
      `${logSymbols.success} You are logged in as ${getUserDisplayName(user)} using ${getProviderName(user.provider)}`,
    )
    return {projectSetup: 'account', user}
  }

  if (options.unattended) {
    throw new InitError(LOGIN_REQUIRED_MESSAGE, exitCodes.RUNTIME_ERROR)
  }

  if (supportsProjectlessSetup) {
    const projectSetup = await promptForProjectSetup({
      allowSkip: options.projectName === undefined && options.importDataset === undefined,
    })
    trace.log({selectedOption: projectSetup, step: 'login'})
    if (projectSetup !== 'account') return {projectSetup}
  } else {
    trace.log({step: 'login'})
    output.warn(LOGIN_REQUIRED_MESSAGE)
  }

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
  return {projectSetup: 'account', user: loggedInUser}
}
