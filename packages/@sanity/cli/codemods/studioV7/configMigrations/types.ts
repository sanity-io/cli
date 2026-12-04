// jscodeshift runs transforms from its own install
/* oxlint-disable n-js/no-unpublished-import */
import {type Collection, type JSCodeshift, type ObjectExpression} from 'jscodeshift'

import {type ConfigFile} from '../config'
import {type ConfigFinding} from '../types'

export interface ConfigMigrationContext {
  file: string
  j: JSCodeshift
  /** The options `prepare` passed to the transform. */
  options: Record<string, unknown>
  root: Collection
  /** For a studio config, the workspace objects it declares. Empty for a CLI config. */
  workspaces: ObjectExpression[]
}

/**
 * A config change that a `sanity` pull request's "Notes for release" describes exactly. Each one
 * lives in its own file in this directory, with tests that copy the pull request's before and after.
 */
export interface ConfigMigration {
  appliesTo: ConfigFile
  /** Stable id, used in the report and in `scripts/studio-v7/migration-steps.json`. */
  id: string
  migrate: (
    context: ConfigMigrationContext,
  ) => Omit<ConfigFinding, 'file' | 'migration' | 'pr' | 'type'>[]
  /** The `sanity` pull request whose notes describe it. */
  pr: number
}
