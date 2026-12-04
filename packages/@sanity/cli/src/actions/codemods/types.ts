import {type Output} from '@sanity/cli-core'

export interface CodeMod {
  description: string
  // Must match filename in `cli/codemods/`
  filename: string
  purpose: string

  /** File extensions the transform runs on when `--extensions` isn't passed. Defaults to `js,ts,tsx`. */
  extensions?: string[]
  /**
   * Runs in the CLI process before the transform (prompts, API lookups). `options` reach the
   * transform's `options` argument; `paths` replace the default target of the whole directory.
   */
  prepare?: (context: {dry: boolean; output: Output; workDir: string}) => Promise<{
    options: Record<string, string>
    paths: string[]
  }>
  verify?: (context: {workDir: string}) => Promise<void>
}
