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

  /**
   * The plugins it uses, nested ones included, with the options each sets as `paths` does. Studio
   * applies a plugin's option when the workspace doesn't set it.
   */
  plugins?: LoadedPlugin[]
}

/** A plugin as a loaded workspace uses it. */
export interface LoadedPlugin {
  /** Its `name`, as `definePlugin` was given it. */
  name: string
  paths: string[]
}

export interface ConfigMigrationContext {
  file: string
  j: JSCodeshift
  /** The options `prepare` passed to the transform. */
  options: Record<string, unknown>
  root: Collection
  /** For a studio config, the object each loaded workspace comes from, when the codemod found it. */
  studioWorkspaces: {object?: ObjectExpression; workspace: StudioWorkspace}[]
  /**
   * What `workspaces` holds: the workspace objects of a studio config, or, for a migration that
   * takes `plugins`, the objects `definePlugin` is given in any file.
   */
  target: 'plugin' | 'workspace'
  /** The workspace or plugin objects to migrate. Empty for a file with none. */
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
   * With `plugin`, `paths` are the options that plugin sets instead, and the codemod can't tell
   * whether it's the project's own code or a package's. `undefined` when nothing applies.
   */
  outside?: (
    workspace: StudioWorkspace,
    context: {located: boolean; plugin?: string},
  ) => string | undefined

  /**
   * Whether it also runs on plugins: on the objects `definePlugin` is given, in any file, with
   * `target: 'plugin'`, and through `outside` on the options the loaded config shows a plugin
   * setting. Plugins share the workspace options it migrates.
   */
  plugins?: true
}
