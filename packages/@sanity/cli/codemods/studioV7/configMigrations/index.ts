// jscodeshift runs transforms from its own install
/* oxlint-disable n-js/no-unpublished-import */
import {readFileSync} from 'node:fs'

import {type Collection, type JSCodeshift} from 'jscodeshift'

import {
  configFileOf,
  findPlugins,
  findProperty,
  findWorkspaces,
  lineOf,
  matchWorkspaces,
  optionAt,
} from '../config'
import {type ConfigFinding} from '../types'
import {betaComments} from './betaComments'
import {betaFormCreate} from './betaFormCreate'
import {createAuthStore} from './createAuthStore'
import {documentComments} from './documentComments'
import {eventsApiDocuments} from './eventsApiDocuments'
import {graphqlSource} from './graphqlSource'
import {presentationPreviewUrl} from './presentationPreviewUrl'
import {reactActivityMode} from './reactActivityMode'
import {scheduledPublishing} from './scheduledPublishing'
import {structureToolSource} from './structureToolSource'
import {type ConfigMigration, type ConfigMigrationContext, type StudioWorkspace} from './types'
import {unstableTasks} from './unstableTasks'
import {validationStatusPublishedReferences} from './validationStatusPublishedReferences'
import {visionBeta} from './visionBeta'
import {workspaceSources} from './workspaceSources'

/** Every config migration, in the order they run. The generator skill adds to this list. */
export const configMigrations: ConfigMigration[] = [
  // Sources first: folding a source in can bring keys the other migrations rewrite
  workspaceSources,
  structureToolSource,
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
  createAuthStore,
  validationStatusPublishedReferences,
]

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

  // Workspaces that share an option through a binding report it once
  const seen = new Set<string>()
  const findings = [
    ...migrations
      .filter((migration) => applies(migration))
      .flatMap((migration) =>
        migration
          .migrate({file, j, options, root, studioWorkspaces, target: 'workspace', workspaces})
          .map(tag(migration)),
      ),
    ...pluginFindings(j, root, file, options, migrations).map(({finding, migration, plugin}) => ({
      ...tag(migration)(finding),
      ...(plugin ? {plugin} : {}),
    })),
  ].filter((finding) => {
    const id = `${finding.migration}\0${finding.line}\0${finding.message}\0${'plugin' in finding ? finding.plugin : ''}`
    if (seen.has(id)) return false
    seen.add(id)
    return true
  })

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
  for (const {migration, plugin, ...finding} of loadedPluginFindings(
    studioWorkspaces,
    migrations,
  )) {
    findings.push({...tag(migration)(finding), loaded: true, plugin})
  }
  return findings
}

/** What the migrations that take `plugins` do to the plugins this file builds, whatever the file. */
function pluginFindings(
  j: JSCodeshift,
  root: Collection,
  file: string,
  options: Record<string, unknown>,
  migrations: ConfigMigration[],
) {
  const plugins = findPlugins(j, root)
  return migrations
    .filter((migration) => migration.plugins)
    .flatMap((migration) =>
      plugins.flatMap(({name, object}) =>
        migration
          .migrate({
            file,
            j,
            options,
            root,
            studioWorkspaces: [],
            target: 'plugin',
            workspaces: [object],
          })
          .map((finding) => ({finding, migration, plugin: name})),
      ),
    )
}

/**
 * What applies to the options the loaded config shows each plugin setting: one finding per
 * plugin and instruction, naming the workspaces that use it. A plugin from a package is out of
 * the codemod's reach, and one in the project may be built where it can't see it, so this covers
 * both. `finalize` drops one that a finding from the plugin's own source covers.
 */
function loadedPluginFindings(
  studioWorkspaces: ConfigMigrationContext['studioWorkspaces'],
  migrations: ConfigMigration[],
) {
  const groups = new Map<
    string,
    {
      instruction: string
      migration: ConfigMigration
      plugin: string
      users: ConfigMigrationContext['studioWorkspaces']
    }
  >()
  for (const used of studioWorkspaces) {
    for (const plugin of used.workspace.plugins ?? []) {
      for (const migration of migrations.filter((migration) => migration.plugins)) {
        const instruction = migration.outside?.(
          {...used.workspace, paths: plugin.paths},
          {located: Boolean(used.object), plugin: plugin.name},
        )
        if (!instruction) continue
        const key = `${migration.id}\0${plugin.name}\0${instruction}`
        const group = groups.get(key) ?? {instruction, migration, plugin: plugin.name, users: []}
        group.users.push(used)
        groups.set(key, group)
      }
    }
  }

  return [...groups.values()].map(({instruction, migration, plugin, users}) => {
    const names = users.map(({workspace}) => `\`${workspace.name}\``)
    const who =
      names.length === 1
        ? `the ${names[0]} workspace uses`
        : `the ${names.slice(0, -1).join(', ')} and ${names.at(-1)} workspaces use`
    // Point at the first `plugins` list the codemod found, or else the workspace
    const object = users.find((user) => user.object)?.object
    return {
      action: 'manual' as const,
      line: object ? lineOf(findProperty(object, 'plugins') ?? object) : 0,
      message: `The \`${plugin}\` plugin, which ${who}, sets options Studio v7 changes. ${instruction}`,
      migration,
      plugin,
    }
  })
}
