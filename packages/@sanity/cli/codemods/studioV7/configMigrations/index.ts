// jscodeshift runs transforms from its own install
/* oxlint-disable n-js/no-unpublished-import */
import {type Collection, type JSCodeshift} from 'jscodeshift'

import {configFileOf, findWorkspaces, matchWorkspaces} from '../config'
import {type ConfigFinding} from '../types'
import {scheduledPublishing} from './scheduledPublishing'
import {type ConfigMigration, type StudioWorkspace} from './types'

/** Every config migration, in the order they run. The generator skill adds to this list. */
export const configMigrations: ConfigMigration[] = [scheduledPublishing]

/** The loaded workspaces `prepare` passes as the `studioWorkspaces` option, if any. */
export function parseStudioWorkspaces(value: unknown): StudioWorkspace[] | undefined {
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
  const loaded =
    kind === 'studioConfig' ? parseStudioWorkspaces(options.studioWorkspaces) : undefined
  const studioWorkspaces = loaded ? matchWorkspaces(j, root, loaded, workspaces) : []

  const findings = migrations
    .filter((migration) => applies(migration))
    .flatMap((migration) =>
      migration.migrate({file, j, options, root, studioWorkspaces, workspaces}).map(tag(migration)),
    )

  // A loaded workspace the codemod couldn't find gets what each migration says applies to it
  for (const {object, workspace} of studioWorkspaces) {
    if (object) continue
    for (const migration of migrations.filter((migration) => applies(migration))) {
      const instruction = migration.outside?.(workspace)
      if (!instruction) continue
      findings.push(
        tag(migration)({
          action: 'manual',
          line: 0,
          message: `The codemod couldn't find the \`${workspace.name}\` workspace in this file: another module or code it can't follow builds it. ${instruction}`,
        }),
      )
    }
  }
  return findings
}
