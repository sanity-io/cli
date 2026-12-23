import {type Output} from '@sanity/cli-core'

/** What `prepare` and `finalize` learn about the run. */
export interface CodeModContext {
  dry: boolean
  /**
   * Whether the hooks may prompt. False without a terminal and with `--json`, where a supervising
   * process (CI, an agent) passes answers with `--option` instead.
   */
  interactive: boolean
  /**
   * Whether the run prints one JSON document instead of text (`--json`). `output.log` and
   * `output.warn` print nothing then: put what a supervising process needs in `result`.
   */
  json: boolean
  output: Output
  workDir: string

  blueprints?: boolean
}

/** Fails the run from `finalize` and still has `--json` print `result`, under `finalize`. */
export class CodeModFinalizeError extends Error {
  readonly result: unknown

  constructor(message: string, result: unknown, options?: ErrorOptions) {
    super(message, options)
    this.name = 'CodeModFinalizeError'
    this.result = result
  }
}

interface PrepareResult {
  options: Record<string, string>
  paths: string[]

  /** Structured details for `--json` output, under `prepare`. */
  result?: unknown
  /**
   * Stops the run before the transform when set: what is missing, such as an answer a
   * non-interactive run needs. The command exits with a usage error, and changes nothing.
   */
  stop?: string
}

export interface CodeMod {
  description: string
  // Must match filename in `cli/codemods/`
  filename: string
  purpose: string

  /**
   * The answers the codemod takes with `--option key=value`, by key, with what each one means.
   * Lets a non-interactive run (CI, an agent) answer what `prepare` would otherwise ask.
   */
  answers?: Record<string, string>
  /** File extensions the transform runs on when `--extensions` isn't passed. Defaults to `js,ts,tsx`. */
  extensions?: string[]
  /**
   * Runs in the CLI process after the transform has succeeded on every file (installs, reports).
   * `options` are the ones `prepare` returned. Skipped when the transform fails or is interrupted.
   */
  finalize?: (
    context: CodeModContext & {options: Record<string, string>},
  ) => Promise<{result?: unknown} | void>
  /**
   * Runs in the CLI process before the transform (prompts, API lookups). `options` reach the
   * transform's `options` argument; `paths` replace the default target of the whole directory.
   */
  prepare?: (
    context: CodeModContext & {
      /** The `--option` answers, validated against `answers`. */
      answers: Record<string, string>
    },
  ) => Promise<PrepareResult>
  verify?: (context: {workDir: string}) => Promise<void>
  /** Cap jscodeshift workers for transforms with a large memory footprint. */
  workerLimit?: number
}
