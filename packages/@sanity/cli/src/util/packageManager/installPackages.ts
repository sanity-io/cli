import {CLIError} from '@oclif/core/errors'
import {exitCodes, type Output} from '@sanity/cli-core'
import {spinner} from '@sanity/cli-core/ux'
import {execa, type Options} from 'execa'

import {getPartialEnvWithNpmPath, type PackageManager} from './packageManagerChoice.js'

type PackageManagerLibs = Exclude<PackageManager, 'manual'>

/** A package manager command that failed, with what it printed. */
export class PackageManagerCommandError extends CLIError {
  readonly commandOutput: string

  constructor(message: string, commandOutput: string) {
    super(message, {exit: exitCodes.RUNTIME_ERROR})
    this.commandOutput = commandOutput
  }
}

/**
 * @internal
 */
interface InstallOptions {
  packageManager: PackageManager
  packages: string[]

  /** Add them to `devDependencies` instead of `dependencies`. */
  dev?: boolean
  /** Add them at the root of a pnpm workspace, which pnpm refuses without `-w`. */
  workspaceRoot?: boolean
}

interface PackageManagerCommands {
  add: {[key in PackageManagerLibs]: (packages: string[]) => string[]}
  addDev: {[key in PackageManagerLibs]: (packages: string[]) => string[]}
  install: {[key in PackageManagerLibs]: string[]}
}

const PACKAGE_MANAGER_COMMANDS: PackageManagerCommands = {
  add: {
    bun: (packages) => ['add', ...packages],
    npm: (packages) => ['install', '--save', ...packages],
    pnpm: (packages) => ['add', '--save-prod', ...packages],
    yarn: (packages) => ['add', ...packages],
  },
  addDev: {
    bun: (packages) => ['add', '--dev', ...packages],
    npm: (packages) => ['install', '--save-dev', ...packages],
    pnpm: (packages) => ['add', '--save-dev', ...packages],
    yarn: (packages) => ['add', '--dev', ...packages],
  },
  install: {
    bun: ['install'],
    npm: ['install'],
    pnpm: ['install'],
    yarn: ['install'],
  },
}

// `manual` has no command of its own, so commands shown to the user fall back to npm
function toLib(packageManager: PackageManager): PackageManagerLibs {
  return packageManager === 'manual' ? 'npm' : packageManager
}

/**
 * The command a user would run by hand to install a project's declared
 * dependencies, eg `pnpm install`.
 *
 * @internal
 */
export function getInstallCommand(packageManager: PackageManager): string {
  const lib = toLib(packageManager)
  return `${lib} ${PACKAGE_MANAGER_COMMANDS.install[lib].join(' ')}`
}

/**
 * The command a user would run by hand to add the given packages to a project,
 * eg `pnpm add --save-prod sanity@5`.
 *
 * @internal
 */
export function getAddCommand(
  packageManager: PackageManager,
  packages: string[],
  {dev = false, workspaceRoot = false}: {dev?: boolean; workspaceRoot?: boolean} = {},
): string {
  const lib = toLib(packageManager)
  return `${lib} ${addArgs(lib, packages, {dev, workspaceRoot}).join(' ')}`
}

function addArgs(
  lib: PackageManagerLibs,
  packages: string[],
  {dev, workspaceRoot}: {dev: boolean; workspaceRoot: boolean},
): string[] {
  const args = PACKAGE_MANAGER_COMMANDS[dev ? 'addDev' : 'add'][lib](packages)
  return workspaceRoot && lib === 'pnpm' ? [...args, '--workspace-root'] : args
}

const IGNORED_BUILDS_NOTICE =
  'pnpm skipped build scripts for some dependencies. Run "pnpm approve-builds" in the project directory to pick which dependencies should be allowed to run scripts.'

// Matches pnpm's `ERR_PNPM_IGNORED_BUILDS` error against whitespace-normalized
// output (pnpm may wrap the message), capturing the list of skipped packages,
// eg `esbuild@0.25.0, sharp@0.34.0.` - the `<pkg>@<version>` token sequence
// ends the capture where the trailing `Run "pnpm approve-builds"…` hint starts
const IGNORED_BUILDS_PATTERN =
  /ERR_PNPM_IGNORED_BUILDS.*?Ignored build scripts: ?((?:[^\s,]+@[^\s,]+[, ]*)+)/

function getIgnoredBuildScripts(commandOutput: string): string[] | undefined {
  const match = commandOutput.replaceAll(/\s+/g, ' ').match(IGNORED_BUILDS_PATTERN)
  if (!match) {
    return undefined
  }

  // The capture allows both comma and whitespace separators (pnpm may print
  // either, and wrapping can drop the comma), so split on both.
  return match[1]
    .split(/[\s,]+/)
    .map((entry) => entry.replace(/\.$/, ''))
    .filter(Boolean)
}

function isEsbuild(ignoredEntry: string): boolean {
  // Entries are on the form `<pkg-name>@<version>` - strip the version,
  // keeping in mind that scoped package names also start with `@`
  return ignoredEntry.replace(/@[^@]+$/, '') === 'esbuild'
}

async function executePackageManagerCommand(
  packageManager: PackageManagerLibs,
  args: string[],
  execOptions: Options,
  output: Output,
  errorMessage: string,
): Promise<void> {
  const progress = spinner({
    discardStdin: !execOptions.cancelSignal,
    text: `Running ${packageManager} ${args.join(' ')}\n`,
  }).start()
  let progressSettled = false
  const fail = () => {
    progressSettled = true
    progress.fail()
  }
  const succeed = () => {
    progressSettled = true
    progress.succeed()
  }

  try {
    const result = await execa(packageManager, args, execOptions)

    if (execOptions.cancelSignal?.aborted) {
      fail()
      execOptions.cancelSignal.throwIfAborted()
    }

    if (result?.exitCode || result?.failed) {
      // pnpm exits non-zero if dependency build scripts were skipped, even though
      // the install itself succeeded. Treat it as a success, but point to
      // `pnpm approve-builds` if anything other than esbuild was skipped
      // (esbuild works without its build script through a JS fallback).
      const commandOutput = [result.stdout, result.stderr]
        .filter((chunk): chunk is string => typeof chunk === 'string')
        .join('\n')
      const ignoredBuilds =
        packageManager === 'pnpm' ? getIgnoredBuildScripts(commandOutput) : undefined

      if (ignoredBuilds) {
        succeed()
        if (ignoredBuilds.some((entry) => !isEsbuild(entry))) {
          output.warn(IGNORED_BUILDS_NOTICE)
        }
        return
      }

      fail()
      // Log both streams - package managers often print the actionable error
      // details to stderr, so logging stdout alone can hide the failure reason.
      output.log(commandOutput)
      throw new PackageManagerCommandError(errorMessage, commandOutput)
    } else {
      succeed()
    }
  } catch (err) {
    if (!progressSettled) {
      fail()
    }
    throw err
  } finally {
    progress.stop()
  }
}

export async function installDeclaredPackages(
  cwd: string,
  packageManager: PackageManager,
  context: {output: Output; workDir: string},
): Promise<void> {
  const {output} = context
  const execOptions: Options = {
    cwd,
    encoding: 'utf8',
    env: getPartialEnvWithNpmPath(cwd),
    reject: false,
    stdio: 'pipe',
  }

  if (packageManager === 'manual') {
    output.log(`Manual installation selected — run '${getInstallCommand('manual')}' or equivalent`)
  } else {
    const args = PACKAGE_MANAGER_COMMANDS.install[packageManager]
    await executePackageManagerCommand(
      packageManager,
      args,
      execOptions,
      output,
      'Dependency installation failed',
    )
  }
}

export async function installNewPackages(
  options: InstallOptions,
  context: {cancelSignal?: AbortSignal; output: Output; timeout?: number; workDir: string},
): Promise<void> {
  const {dev = false, packageManager, packages, workspaceRoot = false} = options
  const {cancelSignal, output, timeout, workDir} = context
  const execOptions: Options = {
    cancelSignal,
    cwd: workDir,
    encoding: 'utf8',
    env: getPartialEnvWithNpmPath(workDir),
    reject: false,
    stdio: 'pipe',
    timeout,
  }

  if (packageManager === 'manual') {
    output.log(
      `Manual installation selected - run '${getAddCommand('manual', packages, {dev, workspaceRoot})}' or equivalent`,
    )
  } else {
    const args = addArgs(packageManager, packages, {dev, workspaceRoot})
    await executePackageManagerCommand(
      packageManager,
      args,
      execOptions,
      output,
      'Package installation failed',
    )
  }
}
