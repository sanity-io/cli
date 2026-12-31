import {execSync, spawn} from 'node:child_process'
import {readFileSync} from 'node:fs'
import path from 'node:path'

import {Args, Flags} from '@oclif/core'
import {exitCodes, SanityCommand, subdebug} from '@sanity/cli-core'

import {codemods} from '../actions/codemods/index.js'
import {type CodeMod, type CodeModContext, CodeModFinalizeError} from '../actions/codemods/types.js'
import {CodemodRunTrace, type CodemodRunTraceData} from '../telemetry/codemod.telemetry.js'
import {getStudioBlueprintsFlag} from '../util/sharedFlags.js'

const codemodeDebug = subdebug('codemod')

const DEFAULT_EXTENSIONS = ['js', 'ts', 'tsx']

/**
 * A `.gitignore` as jscodeshift `--ignore-pattern` values. jscodeshift's own `--ignore-config`
 * turns a negated pattern (`!.env.example`) into one that matches every file, so negations are
 * left out: at worst, a file `.gitignore` re-includes isn't transformed.
 */
/** `--option key=value` flags as answers, rejecting keys the codemod doesn't take. */
export function parseAnswers(options: string[], mod: CodeMod): Record<string, string> {
  const answers: Record<string, string> = {}
  for (const option of options) {
    const separator = option.indexOf('=')
    if (separator <= 0) throw new Error(`Expected --option key=value, got "${option}".`)
    const key = option.slice(0, separator).trim()
    if (!mod.answers || !(key in mod.answers)) {
      const known = Object.keys(mod.answers ?? {})
      throw new Error(
        known.length > 0
          ? `This codemod has no option "${key}". It takes: ${known.join(', ')}.`
          : `This codemod takes no options, but got "${key}".`,
      )
    }
    answers[key] = option.slice(separator + 1).trim()
  }
  return answers
}

export function gitIgnorePatterns(content: string): string[] {
  return content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#') && !line.startsWith('!'))
}

/** The jscodeshift major the transforms in `codemods/` are tested with (its devDependency). */
export const JSCODESHIFT = 'jscodeshift@17'

/** The document `--json` prints, the run's only output on stdout. */
export interface CodemodJsonResult {
  codemod: string
  dry: boolean
  /** `needs-input`: `prepare` stopped the run before the transform, and nothing changed. */
  status: 'completed' | 'failed' | 'needs-input'

  /** Why the run failed, for `failed`. */
  error?: string
  /** What `finalize` returned. */
  finalize?: unknown
  /** What `prepare` returned. */
  prepare?: unknown
}

/** How far a run got and how it ended, for its telemetry trace. */
type CodemodRun = Pick<CodemodRunTraceData, 'outcome' | 'stage'>

interface CodemodFlags {
  dry: boolean
  'no-verify': boolean

  blueprints?: boolean
  extensions?: string
  option?: string[]
}

export class CodemodCommand extends SanityCommand<typeof CodemodCommand> {
  static override args = {
    codemodName: Args.string({
      description: 'Name of the codemod to run',
      required: false,
    }),
  }

  static override description = 'Updates Sanity Studio codebase with a code modification script'

  static override enableJsonFlag = true

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %>',
      description: 'Show available code mods',
    },
    {
      command: '<%= config.bin %> <%= command.id %> reactIconsV3 --dry',
      description: 'Run codemod to transform react-icons imports (dry run)',
    },
    {
      command: '<%= config.bin %> <%= command.id %> dashboard --dry --json',
      description:
        'Print what a codemod would do, and the answers it needs, as JSON for an agent or script',
    },
  ]

  static override flags = {
    ...getStudioBlueprintsFlag(),
    dry: Flags.boolean({
      default: false,
      description: 'Dry run (no changes are made to files)',
    }),
    extensions: Flags.string({
      description: `Transform files with these file extensions (comma separated). Defaults to the codemod's own list, or ${DEFAULT_EXTENSIONS.join(',')}`,
    }),
    'no-verify': Flags.boolean({
      default: false,
      description: 'Skip verification steps before running codemod',
    }),
    option: Flags.string({
      description:
        'An answer for the codemod, as key=value, so it needs no prompt. Repeat it for several answers. Run `sanity codemod` to see the answers each codemod takes',
      multiple: true,
    }),
  }

  public async run(): Promise<void> {
    const {args, flags} = await this.parse(CodemodCommand)
    const {codemodName} = args
    const workDir = process.cwd()

    if (!codemodName) {
      this.printMods()
      return
    }

    // Names match case-insensitively, eg `reacticonsv3` finds `reactIconsV3`
    const found = Object.entries(codemods).find(
      ([name]) => name.toLowerCase() === codemodName.toLowerCase(),
    )
    if (!found) {
      this.error(`Codemod with name "${codemodName}" not found`, {exit: exitCodes.RUNTIME_ERROR})
    }
    const [name, mod] = found as [CodemodRunTraceData['codemod'], CodeMod]

    const json = this.jsonEnabled()
    const run: CodemodRun = {outcome: 'failed', stage: 'verify'}
    const started = Date.now()
    const trace = this.telemetry.trace(CodemodRunTrace)
    trace.start()
    let failure: unknown
    try {
      await this.runCodemod({codemodName, flags, json, mod, run, workDir})
    } catch (error) {
      failure = error
      throw error
    } finally {
      trace.log({
        codemod: name,
        dry: flags.dry,
        durationSeconds: Math.round((Date.now() - started) / 1000),
        mode: json ? 'json' : this.isUnattended() ? 'unattended' : 'interactive',
        ...run,
      })
      if (run.outcome === 'failed') {
        trace.error(failure instanceof Error ? failure : new Error('The codemod failed'))
      } else {
        trace.complete()
      }
    }
  }

  private ensureNpx(): void {
    try {
      const npxHelp = execSync('npx --help', {encoding: 'utf8'})
      if (!npxHelp.includes('npm')) {
        this.error('Not the npx we expected', {exit: exitCodes.RUNTIME_ERROR})
      }
    } catch {
      this.error(
        `Failed to run "npx" - required to run codemods. Do you have a recent version of npm installed?`,
        {exit: exitCodes.RUNTIME_ERROR},
      )
    }
  }

  private printMods(): void {
    this.log('Available code modifications:\n')

    for (const [modName, mod] of Object.entries(codemods)) {
      this.log(`${modName} - ${mod.purpose}`)
      for (const [key, meaning] of Object.entries(mod.answers ?? {})) {
        this.log(`  --option ${key}=… ${meaning}`)
      }
    }
  }

  /**
   * Verifies, prepares, transforms and finalizes, recording in `run` how far it got and how it
   * ended. An exit or error it throws leaves `run.outcome` as `failed` unless it set another.
   */
  private async runCodemod({
    codemodName,
    flags,
    json,
    mod,
    run,
    workDir,
  }: {
    codemodName: string
    flags: CodemodFlags
    json: boolean
    mod: CodeMod
    run: CodemodRun
    workDir: string
  }): Promise<void> {
    // Verify if there is any verification defined, and user has not opted out of it
    if (typeof mod.verify === 'function' && !flags['no-verify']) {
      try {
        await mod.verify({workDir})
      } catch (error) {
        const err = error instanceof Error ? error : new Error(String(error))
        codemodeDebug('Verification failed: %s', err.message)
        this.error(`Verification failed: ${err.message}`, {exit: exitCodes.RUNTIME_ERROR})
      }
    }

    // If extensions are defined, they come in as CSV, so split and normalize them
    const exts = flags.extensions
      ? flags.extensions.split(',').map((ext) => ext.trim().replace(/^\./, ''))
      : (mod.extensions ?? DEFAULT_EXTENSIONS)

    const dryRun = flags.dry

    // We use npx to run jscodeshift, so verify that it exists and works before using it
    this.ensureNpx()

    let answers: Record<string, string>
    try {
      answers = parseAnswers(flags.option ?? [], mod)
    } catch (error) {
      this.error(error instanceof Error ? error.message : String(error), {
        exit: exitCodes.USAGE_ERROR,
      })
    }

    const context: CodeModContext = {
      blueprints: flags.blueprints,
      dry: dryRun,
      interactive: !this.isUnattended(),
      json,
      output: this.output,
      workDir,
    }
    const report = (result: Omit<CodemodJsonResult, 'codemod' | 'dry'>) => {
      if (json) this.logJson({codemod: codemodName, dry: dryRun, ...result})
    }

    run.stage = 'prepare'
    const prepared = await mod.prepare?.({...context, answers})
    if (prepared?.stop) {
      run.outcome = 'needs-input'
      if (json) {
        report({error: prepared.stop, prepare: prepared.result, status: 'needs-input'})
        this.exit(exitCodes.USAGE_ERROR)
      }
      this.error(prepared.stop, {exit: exitCodes.USAGE_ERROR})
    }
    // jscodeshift JSON-parses option values, so encode them to keep strings like "2024" as strings
    const transformOptions = Object.entries(prepared?.options ?? {}).map(
      ([key, value]) => `--${key}=${JSON.stringify(value)}`,
    )

    // If there is a gitignore in the target folder, we want to use that to know
    // which folders to ignore - eg `dist`, `coverage` or whatever
    let gitIgnore = ''
    try {
      gitIgnore = readFileSync(path.join(workDir, '.gitignore'), 'utf8')
    } catch {
      // No .gitignore
    }

    // Build the CLI command arguments
    const cliRoot = path.resolve(import.meta.dirname, '../..')
    const modPath = path.resolve(path.join(cliRoot, 'codemods', mod.filename))
    const cmdArgs = [
      JSCODESHIFT,
      '--ignore-pattern',
      'node_modules',
      '--ignore-pattern',
      'dist',
      ...gitIgnorePatterns(gitIgnore).flatMap((pattern) => ['--ignore-pattern', pattern]),
      '-t',
      modPath,
      '--extensions',
      exts.join(','),
      dryRun && '--dry',
      mod.workerLimit && `--cpus=${mod.workerLimit}`,
      // Without it, a file the transform can't parse is skipped and the run still succeeds
      '--fail-on-error',
      ...transformOptions,
      ...(prepared?.paths ?? [workDir]),
    ].filter((item): item is string => typeof item === 'string')

    run.stage = 'transform'
    const child = spawn('npx', cmdArgs, {
      // With --json, stdout carries only the JSON document, so jscodeshift reports on stderr
      stdio: json ? ['inherit', process.stderr, process.stderr] : 'inherit',
    })

    let interrupted = false
    const handleSigint = () => {
      interrupted = true
      child.kill(2)
    }

    process.on('SIGINT', handleSigint)

    // Wait inside run() so oclif handles the exit, rather than throwing from an event callback
    const code = await new Promise<number | null>((resolve) => {
      child.on('close', resolve)
    })
    process.removeListener('SIGINT', handleSigint)

    // A failed or interrupted transform leaves files half-migrated, so don't build on it
    if (code || interrupted) {
      if (interrupted) run.outcome = 'interrupted'
      const error = interrupted
        ? 'Interrupted.'
        : `The transform failed on at least one file (exit code ${code}): its error above names the file. Fix it, or pass --extensions to leave that kind of file out, then run the codemod again. Nothing after the transform ran${mod.finalize ? ', such as installing packages' : ''}.`
      report({error, prepare: prepared?.result, status: 'failed'})
      if (!json && !interrupted) this.warn(error)
      this.exit(code || undefined)
    }

    run.stage = 'finalize'
    let finalized: {result?: unknown} | void
    try {
      finalized = await mod.finalize?.({...context, options: prepared?.options ?? {}})
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error))
      codemodeDebug('Finalize failed: %s', err.message)
      if (json) {
        report({
          error: err.message,
          ...(error instanceof CodeModFinalizeError ? {finalize: error.result} : {}),
          prepare: prepared?.result,
          status: 'failed',
        })
        this.exit(exitCodes.RUNTIME_ERROR)
      }
      this.error(err.message, {exit: exitCodes.RUNTIME_ERROR})
    }

    run.outcome = 'completed'
    report({finalize: finalized?.result, prepare: prepared?.result, status: 'completed'})
  }
}
