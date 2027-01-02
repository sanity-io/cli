import {dirname, extname, resolve} from 'node:path'

import {Parser} from '@oclif/core'
import {CLIError} from '@oclif/core/errors'
import {
  type CliConfig,
  exitCodes,
  getCliConfig,
  promisifyWorker,
  tryFindStudioConfigPath,
} from '@sanity/cli-core'

import {getBlueprintStudioCliConfig} from '../../util/blueprintCliConfig.js'
import {findBlueprintStudio, type NamedBlueprintStudioLookup} from '../../util/blueprintStudio.js'
import {findCheckoutBlueprintFile} from '../../util/checkoutBlueprint.js'
import {getProjectEnvMode, injectProjectEnv, withProjectEnv} from '../../util/projectEnv.js'
import {getStudioBlueprintsFlag} from '../../util/sharedFlags.js'
import {createStudioStackWarning} from '../../util/studioStackWarning.js'
import {getStudioCommandWorkDir, resolveStudioCommandConfig} from './blueprintMode.js'

interface StudioCommandOptions {
  blueprints: boolean | undefined
  command: {
    getCliConfig(): Promise<CliConfig>
    getProjectRoot(): Promise<{directory: string}>
  }
  commandId: string
  studioName: string | undefined
  warn: (message: string) => void
}

export async function resolveStudioCommand(options: StudioCommandOptions) {
  const {blueprints, command, commandId, studioName, warn} = options
  const envMode = getProjectEnvMode(commandId)

  if (studioName === undefined) {
    const workDir = await getStudioCommandWorkDir(command)
    const config = await resolveStudioCommandConfig({
      blueprints,
      envMode,
      loadCliConfig: () => command.getCliConfig(),
      warn,
      workDir,
    })
    const onStackResolved = config.blueprintDirectory
      ? createStudioStackWarning({commandId, warn, workDir})
      : undefined
    return {...config, onStackResolved, workDir}
  }

  checkBlueprintsMode(blueprints)

  const cwd = process.cwd()
  const blueprintPath = findCheckoutBlueprintFile(cwd)?.path
  if (!blueprintPath) throw missingBlueprint()
  const blueprintDirectory = dirname(blueprintPath)
  const lookup = await findStudioRoot(cwd, blueprintPath, studioName, envMode)
  const {root} = requireStudio(lookup, studioName, {bootstrap: true})
  const workDir = resolve(blueprintDirectory, root)
  if (!(await tryFindStudioConfigPath(workDir))) {
    throw new CLIError(
      `No Studio config found at ${workDir}. Set the \`root\` of "${studioName}" to the directory containing its \`sanity.config.*\`.`,
      {exit: exitCodes.RUNTIME_ERROR},
    )
  }

  if (findCheckoutBlueprintFile(workDir, blueprintDirectory)?.path !== blueprintPath) {
    throw new CLIError(
      `The root of "${studioName}" is outside the scope of ${blueprintPath}. Set its \`root\` to a Studio in this Blueprint.`,
      {exit: exitCodes.USAGE_ERROR},
    )
  }

  injectProjectEnv(envMode, commandId, workDir, warn)
  if (blueprints === undefined) {
    const {flags} = await Parser.parse([], {flags: getStudioBlueprintsFlag()})
    checkBlueprintsMode(flags.blueprints)
  }

  const final = await findBlueprintStudio(cwd, studioName, getProjectEnvMode(commandId))
  if (
    final.status === 'loaded' &&
    (final.blueprintPath !== blueprintPath ||
      !final.studio ||
      resolve(blueprintDirectory, final.studio.root) !== workDir)
  ) {
    throw new CLIError(
      `Studio "${studioName}" changed name or root after loading its environment. Define its name and root using variables available beside the Blueprint or in the shell.`,
      {exit: exitCodes.RUNTIME_ERROR},
    )
  }

  const studio = requireStudio(final, studioName)
  const cliConfig = await getBlueprintStudioCliConfig({
    loadCliConfig: () => getCliConfig(workDir),
    studio,
    warn,
  })
  const onStackResolved = createStudioStackWarning({commandId, warn, workDir})
  return {
    blueprintDirectory,
    cliConfig,
    mode: 'blueprints' as const,
    onStackResolved,
    studio,
    workDir,
  }
}

async function findStudioRoot(
  workDir: string,
  blueprintPath: string,
  name: string,
  envMode: string,
): Promise<NamedBlueprintStudioLookup<{root: string}>> {
  if (extname(blueprintPath) === '.json') return findBlueprintStudio(workDir, name)

  const env = await withProjectEnv(envMode, dirname(blueprintPath), () => ({...process.env}))
  // An executable Blueprint may read env at module scope. Keep its first evaluation in a
  // separate module cache so the selected Studio's settings are evaluated under its own env.
  return promisifyWorker(new URL('../../util/blueprintStudioRoot.worker.js', import.meta.url), {
    env,
    terminateOnSettle: false,
    workerData: {name, workDir},
  })
}

function requireStudio<Studio>(
  lookup: NamedBlueprintStudioLookup<Studio>,
  name: string,
  {bootstrap = false}: {bootstrap?: boolean} = {},
): Studio {
  if (lookup.status === 'missing') throw missingBlueprint()
  if (lookup.status === 'unreadable') {
    const guidance =
      bootstrap && extname(lookup.blueprintPath) !== '.json'
        ? '\nPut environment variables needed to find the Studio in the shell or an .env file beside the Blueprint, or run the command from the Studio directory.'
        : ''
    throw new CLIError(
      `Could not load Blueprint at ${lookup.blueprintPath}.\n${lookup.error}${guidance}`,
      {exit: exitCodes.RUNTIME_ERROR},
    )
  }

  if (lookup.status === 'ambiguous') {
    throw new CLIError(
      `Several resources in ${lookup.blueprintPath} are named "${name}". Give each resource a unique name and rerun with the Studio name.`,
      {exit: exitCodes.USAGE_ERROR},
    )
  }

  if (!lookup.studio) {
    throw new CLIError(
      `"${name}" does not name a Studio resource in ${lookup.blueprintPath}. Pass the name from a \`defineStudio\` declaration.`,
      {exit: exitCodes.USAGE_ERROR},
    )
  }
  return lookup.studio
}

function missingBlueprint(): CLIError {
  return new CLIError(
    'No Blueprint found. Run this command from the directory containing your Blueprint to use `--studio`.',
    {exit: exitCodes.USAGE_ERROR},
  )
}

function checkBlueprintsMode(blueprints: boolean | undefined): void {
  if (blueprints === false) {
    throw new CLIError(
      '`--studio` requires Blueprints mode. Remove `--no-blueprints` or unset `SANITY_CLI_BLUEPRINTS_ENABLED`.',
      {exit: exitCodes.USAGE_ERROR},
    )
  }
}
