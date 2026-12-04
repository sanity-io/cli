import {type Output} from '@sanity/cli-core'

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
  finalize?: (context: {
    dry: boolean
    options: Record<string, string>
    output: Output
    workDir: string
  }) => Promise<void>
  /**
   * Runs in the CLI process before the transform (prompts, API lookups). `options` reach the
   * transform's `options` argument; `paths` replace the default target of the whole directory.
   */
  prepare?: (context: {
    /** The `--option` answers, validated against `answers`. */
    answers: Record<string, string>
    dry: boolean
    output: Output
    workDir: string
  }) => Promise<{
    options: Record<string, string>
    paths: string[]
  }>
  verify?: (context: {workDir: string}) => Promise<void>
}
