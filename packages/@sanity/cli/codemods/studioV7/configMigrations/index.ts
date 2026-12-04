// jscodeshift runs transforms from its own install
/* oxlint-disable n-js/no-unpublished-import */
import {type Collection, type JSCodeshift} from 'jscodeshift'

import {configFileOf, findWorkspaces} from '../config'
import {type ConfigFinding} from '../types'
import {betaComments} from './betaComments'
import {betaFormCreate} from './betaFormCreate'
import {documentComments} from './documentComments'
import {eventsApiDocuments} from './eventsApiDocuments'
import {graphqlSource} from './graphqlSource'
import {presentationPreviewUrl} from './presentationPreviewUrl'
import {reactActivityMode} from './reactActivityMode'
import {scheduledPublishing} from './scheduledPublishing'
import {type ConfigMigration} from './types'
import {unstableTasks} from './unstableTasks'
import {visionBeta} from './visionBeta'
import {workspaceSources} from './workspaceSources'

/** Every config migration, in the order they run. The generator skill adds to this list. */
export const configMigrations: ConfigMigration[] = [
  // Sources first: folding a source in can bring keys the other migrations rewrite
  workspaceSources,
  scheduledPublishing,
  unstableTasks,
  documentComments,
  betaFormCreate,
  eventsApiDocuments,
  reactActivityMode,
  betaComments,
  visionBeta,
  presentationPreviewUrl,
  graphqlSource,
]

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
