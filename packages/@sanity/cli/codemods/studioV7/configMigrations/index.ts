// jscodeshift runs transforms from its own install
/* oxlint-disable n-js/no-unpublished-import */
import {readFileSync} from 'node:fs'

import {type Collection, type JSCodeshift} from 'jscodeshift'

import {configFileOf, findWorkspaces, lineOf, matchWorkspaces, optionAt} from '../config'
import {type ConfigFinding} from '../types'
import {scheduledPublishing} from './scheduledPublishing'
import {type ConfigMigration, type StudioWorkspace} from './types'

/** Every config migration, in the order they run. The generator skill adds to this list. */
export const configMigrations: ConfigMigration[] = [scheduledPublishing]

/**
 * The loaded workspaces `prepare` passes, if any: in the file `studioWorkspacesPath` names, or
 * inline as `studioWorkspaces`.
 */
export function parseStudioWorkspaces(
  options: Record<string, unknown>,
): StudioWorkspace[] | undefined {
  const {studioWorkspaces, studioWorkspacesPath} = options
  const value =
    typeof studioWorkspacesPath === 'string' && studioWorkspacesPath
      ? readFileSync(studioWorkspacesPath, 'utf8')
      : studioWorkspaces
  if (typeof value !== 'string' || !value) return undefined
  const parsed: unknown = JSON.parse(value)
  return Array.isArray(parsed) ? (parsed as StudioWorkspace[]) : undefined
}

export function runConfigMigrations(
  j: JSCodeshift,
  root: Collection,
  file: string,
  options: Record<string, unknown>,
  migrations = configMigrations,
): ConfigFinding[] {
  const kind = configFileOf(file)
  const applies = (migration: ConfigMigration) =>
    migration.appliesTo === 'anyFile' || migration.appliesTo === kind
  const tag =
    (migration: ConfigMigration) => (finding: ReturnType<ConfigMigration['migrate']>[number]) => ({
      ...finding,
      file,
      migration: migration.id,
      pr: migration.pr,
      type: 'config' as const,
    })

  const workspaces = kind === 'studioConfig' ? findWorkspaces(j, root) : []
  const loaded = kind === 'studioConfig' ? parseStudioWorkspaces(options) : undefined
  const studioWorkspaces = loaded ? matchWorkspaces(j, root, loaded, workspaces) : []

  // The options each found workspace sets where the codemod can't see them, before any edit
  const hidden = new Map<StudioWorkspace, string[]>()
  for (const {object, workspace} of studioWorkspaces) {
    if (!object) continue
    const unseen = workspace.paths.filter((path) => !optionAt(j, root, object, path.split('.')))
    if (unseen.length > 0) hidden.set(workspace, unseen)
  }

  const findings = migrations
    .filter((migration) => applies(migration))
    .flatMap((migration) =>
      migration.migrate({file, j, options, root, studioWorkspaces, workspaces}).map(tag(migration)),
    )

  // What the migrations couldn't reach: a loaded workspace the codemod couldn't find, or options
  // of one it found that come from where it can't see. Each migration says what applies.
  for (const {object, workspace} of studioWorkspaces) {
    const unseen = object ? hidden.get(workspace) : workspace.paths
    if (!unseen) continue
    for (const migration of migrations.filter((migration) => applies(migration))) {
      const instruction = migration.outside?.({...workspace, paths: unseen}, {located: !!object})
      if (!instruction) continue
      findings.push(
        tag(migration)({
          action: 'manual',
          line: object ? lineOf(object) : 0,
          message: object
            ? `The \`${workspace.name}\` workspace gets options from code the codemod can't follow, such as a spread, an import or a function call. ${instruction}`
            : `The codemod couldn't find the \`${workspace.name}\` workspace in this file: another module or code it can't follow builds it. ${instruction}`,
        }),
      )
    }
  }
  return findings
}
