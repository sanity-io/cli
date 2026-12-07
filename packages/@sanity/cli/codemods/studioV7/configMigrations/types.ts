// jscodeshift runs transforms from its own install
/* oxlint-disable n-js/no-unpublished-import */
import {type Collection, type JSCodeshift, type ObjectExpression} from 'jscodeshift'

import {type ConfigFile} from '../config'
import {type ConfigFinding} from '../types'

/**
 * A workspace as Studio loads it, from the config `prepare` ran. It sees every workspace, however
 * the config builds it, but no functions.
 */
export interface StudioWorkspace {
  index: number
  name: string
  /** The options it sets, as dotted paths (`beta.comments`), without their values. */
  paths: string[]
  /** What `prepare` decided about the `@sanity/scheduled-publishing` plugin. */
  scheduledPublishing: {format?: string; install: boolean}
}

export interface ConfigMigrationContext {
  file: string
  j: JSCodeshift
  /** The options `prepare` passed to the transform. */
  options: Record<string, unknown>
  root: Collection
  /** For a studio config, the object each loaded workspace comes from, when the codemod found it. */
  studioWorkspaces: {object?: ObjectExpression; workspace: StudioWorkspace}[]
  /** For a studio config, the workspace objects it declares. Empty for other files. */
  workspaces: ObjectExpression[]
}

/**
 * A config change that a `sanity` pull request's "Notes for release" describes exactly. Each one
 * lives in its own file in this directory, with tests that copy the pull request's before and after.
 */
export interface ConfigMigration {
  /**
   * The files it runs on: a studio or CLI config, or `anyFile` for a migration that only edits
   * plugin calls, which can be configured in any module.
   */
  appliesTo: 'anyFile' | ConfigFile
  /** Stable id, used in the report and in `scripts/studio-v7/migration-steps.json`. */
  id: string
  migrate: (
    context: ConfigMigrationContext,
  ) => Omit<ConfigFinding, 'file' | 'migration' | 'pr' | 'type'>[]
  /** The `sanity` pull request whose notes describe it. */
  pr: number

  /**
   * What to tell the user about options of a loaded workspace that the codemod couldn't edit,
   * from the options it sets. `located` is false for a workspace it couldn't find in the studio
   * config at all (built in another module, or by code it can't follow), whose `paths` are all
   * its options. It's true for one it found, whose `paths` are then only the options it couldn't
   * see there (from a spread, an import or a call), which `migrate` so never reached.
   * `undefined` when nothing applies.
   */
  outside?: (workspace: StudioWorkspace, context: {located: boolean}) => string | undefined
}
