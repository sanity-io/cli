import {defineTrace} from '@sanity/telemetry'

/**
 * The codemods the trace may name. The telemetry sanitizer drops any other value, so add a new
 * codemod here when it's added to `actions/codemods/index.ts` (a test checks they match).
 */
export const CODEMOD_NAMES = [
  'dashboard',
  'dashboard-views-v1',
  'deskRename',
  'partsTypeDirective',
  'reactIconsV3',
  'studio-v7',
] as const

export interface CodemodRunTraceData {
  codemod: (typeof CODEMOD_NAMES)[number]
  dry: boolean
  /** Rounded to the second: how long the run took, prompts and package installs included. */
  durationSeconds: number
  /**
   * Who ran it: `json` is a supervising process such as an agent, `unattended` a script, CI or an
   * agent without `--json` (no TTY, or `--yes`), and `interactive` a person at a terminal.
   */
  mode: 'interactive' | 'json' | 'unattended'
  /** `needs-input`: it stopped before changing anything, for answers it couldn't ask for. */
  outcome: 'completed' | 'failed' | 'interrupted' | 'needs-input'
  /** The last stage it reached, which is where it stopped unless `outcome` is `completed`. */
  stage: 'finalize' | 'prepare' | 'transform' | 'verify'
}

/** Logged once per `sanity codemod <name>` run, however it ends. */
export const CodemodRunTrace = defineTrace<CodemodRunTraceData>({
  description: 'User ran a codemod',
  name: 'CLI Codemod Run',
  version: 1,
})
