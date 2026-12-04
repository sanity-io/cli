// jscodeshift runs transforms from its own install
/* oxlint-disable n-js/no-unpublished-import */
import {type Collection, type JSCodeshift} from 'jscodeshift'

import {configFileOf, findWorkspaces} from '../config'
import {type ConfigFinding} from '../types'
import {scheduledPublishing} from './scheduledPublishing'
import {type ConfigMigration} from './types'

/** Every config migration, in the order they run. The generator skill adds to this list. */
export const configMigrations: ConfigMigration[] = [scheduledPublishing]

export function runConfigMigrations(
  j: JSCodeshift,
  root: Collection,
  file: string,
  options: Record<string, unknown>,
  migrations = configMigrations,
): ConfigFinding[] {
  const kind = configFileOf(file)
  if (!kind) return []

  const workspaces = kind === 'studioConfig' ? findWorkspaces(j, root) : []
  return migrations
    .filter((migration) => migration.appliesTo === kind)
    .flatMap((migration) =>
      migration.migrate({file, j, options, root, workspaces}).map((finding) => ({
        ...finding,
        file,
        migration: migration.id,
        pr: migration.pr,
        type: 'config' as const,
      })),
    )
}
