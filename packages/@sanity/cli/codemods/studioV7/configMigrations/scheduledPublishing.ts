// jscodeshift runs transforms from its own install
/* oxlint-disable n-js/no-unpublished-import */
import {type CallExpression, type JSCodeshift, type ObjectExpression} from 'jscodeshift'

import {
  ensureImport,
  findProperty,
  importedNames,
  keySource,
  lineOf,
  optionAt,
  removeProperty,
  resolveObject,
  type TopLevel,
  topLevelValues,
  valueOf,
  workspaceName,
} from '../config'
import {isNameUsed, isRead} from '../imports'
import {type ConfigMigration, type StudioWorkspace} from './types'

const PLUGIN_PACKAGE = '@sanity/scheduled-publishing'
const PLUGIN = 'scheduledPublishing'

type Findings = ReturnType<ConfigMigration['migrate']>

/** `all`, `none`, or the names of the workspaces that use scheduled publishing. */
type Answer = {kind: 'all'} | {kind: 'names'; names: Set<string>} | {kind: 'none'}

export function parseAnswer(value: unknown): Answer {
  const text = typeof value === 'string' ? value.trim() : ''
  if (text === 'all' || text === 'yes') return {kind: 'all'}
  if (text === '' || text === 'none' || text === 'no') return {kind: 'none'}
  return {
    kind: 'names',
    names: new Set(
      text
        .split(',')
        .map((name) => name.trim())
        .filter(Boolean),
    ),
  }
}

/** How to add the plugin to a workspace by hand, with the date format it had. */
function addPlugin({scheduledPublishing}: StudioWorkspace): string {
  const options = scheduledPublishing.format
    ? `{inputDateTimeFormat: ${JSON.stringify(scheduledPublishing.format)}}`
    : ''
  return `Add \`${PLUGIN}(${options})\` from \`${PLUGIN_PACKAGE}\` to its \`plugins\`, and set \`scheduledDrafts: {enabled: false}\` on it.`
}

/** Whether a plugins array already calls the plugin under its local name. */
/**
 * Whether a `plugins` list calls the plugin, following what it spreads in: a literal list, a
 * top-level `const`, or the `plugins` of an object one holds (`...base.plugins`). `maybe` when it
 * spreads in something the codemod can't read, such as an import or a call.
 */
function callsPlugin(
  j: JSCodeshift,
  plugins: unknown,
  local: string,
  topLevel: TopLevel,
  seen = new Set<string>(),
): 'maybe' | 'no' | 'yes' {
  if (j.Identifier.check(plugins)) {
    if (seen.has(plugins.name) || !topLevel.values.has(plugins.name)) return 'maybe'
    return callsPlugin(
      j,
      topLevel.values.get(plugins.name),
      local,
      topLevel,
      new Set([...seen, plugins.name]),
    )
  }
  if (
    j.MemberExpression.check(plugins) &&
    !plugins.computed &&
    keyOf(plugins.property) === 'plugins'
  ) {
    // `base.plugins`: where `base` gets its `plugins`, own or from what it spreads in
    const holder = resolveObject(j, plugins.object, topLevel)
    const list = holder ? pluginsOf(j, holder, topLevel) : 'unknown'
    if (list === 'none') return 'no'
    return list === 'unknown' ? 'maybe' : callsPlugin(j, list, local, topLevel, seen)
  }
  if (!j.ArrayExpression.check(plugins)) return 'maybe'

  let answer: 'maybe' | 'no' = 'no'
  for (const element of plugins.elements) {
    if (
      j.CallExpression.check(element) &&
      j.Identifier.check(element.callee) &&
      element.callee.name === local
    ) {
      return 'yes'
    }
    if (j.SpreadElement.check(element)) {
      const spread = callsPlugin(j, element.argument, local, topLevel, seen)
      if (spread === 'yes') return 'yes'
      if (spread === 'maybe') answer = 'maybe'
    }
  }
  return answer
}

/**
 * The value an object's `plugins` has, followed through the objects it spreads in to where it's
 * written. `none` when nothing sets it, `unknown` when a spread the codemod can't read may.
 */
function pluginsOf(j: JSCodeshift, object: ObjectExpression, topLevel: TopLevel): unknown {
  const source = keySource(j, object, 'plugins', topLevel)
  if (source.kind === 'own') return valueOf(source.property)
  if (source.kind === 'spread') return pluginsOf(j, source.object, topLevel)
  return source.kind
}

function keyOf(node: unknown): string | undefined {
  return node && typeof node === 'object' && 'name' in node && typeof node.name === 'string'
    ? node.name
    : undefined
}

/**
 * Studio v7 drops legacy scheduled publishing and ignores the `scheduledPublishing` workspace
 * option (sanity#16702, sanity#17102), so the option goes from every workspace. Workspaces that
 * used it get the plugin, which `finalize` installs. `prepare` decides which, per workspace of the
 * loaded config (`studioWorkspaces`), or, when it couldn't load the config, takes the user's
 * answer as given (`scheduledPublishing`: `all`, `none`, or workspace names). A workspace that
 * gets the plugin
 * keeps its `inputDateTimeFormat`, and has scheduled drafts turned off so the plugin's Schedule
 * action is the one the studio shows.
 */
export const scheduledPublishing: ConfigMigration = {
  appliesTo: 'studioConfig',
  id: 'scheduled-publishing',
  migrate: ({j, options, root, studioWorkspaces, workspaces}) => {
    const findings: Findings = []
    const decided = studioWorkspaces.length > 0
    const answer: Answer = decided
      ? studioWorkspaces.some(({workspace}) => workspace.scheduledPublishing.install)
        ? {kind: 'names', names: new Set()}
        : {kind: 'none'}
      : parseAnswer(options.scheduledPublishing)
    const topLevel = topLevelValues(j, root)
    const formats = new Map<ObjectExpression, unknown>()
    // Bindings the removed options read (a const, an import), which may have no other use now
    const readBindings = new Map<string, number>()

    // Read every workspace's option before removing any: workspaces can share one, through a
    // const they spread in, and each keeps its date format
    const written = new Map<ObjectExpression['properties'][number], ObjectExpression>()
    const conditional = new Map<ObjectExpression['properties'][number], string>()
    for (const workspace of workspaces) {
      const found = optionAt(j, root, workspace, [PLUGIN], topLevel)
      if (!found) continue
      written.set(found.property, found.holder)
      const value = valueOf(found.property)
      // The option may be written inline, or name a top-level const (`scheduledPublishing,`)
      const object = resolveObject(j, value, topLevel)
      if (object) {
        const format = valueOf(findProperty(object, 'inputDateTimeFormat'))
        if (format) formats.set(workspace, format)
        // `prepare` decided from the value `enabled` had when the codemod ran, which may differ
        // where the studio runs (`enabled: isProduction`)
        const enabled = valueOf(findProperty(object, 'enabled'))
        if (enabled && !j.BooleanLiteral.check(enabled) && !conditional.has(found.property)) {
          conditional.set(found.property, j(enabled as never).toSource())
        }
      }
    }
    for (const [property, holder] of written) {
      removeProperty(holder, PLUGIN)
      const value = valueOf(property)
      if (j.Identifier.check(value)) readBindings.set(value.name, lineOf(property))
      findings.push({
        action: 'applied',
        line: lineOf(property),
        message: 'Removed the `scheduledPublishing` option, which Studio v7 ignores.',
      })
      const condition = conditional.get(property)
      if (condition) {
        findings.push({
          action: 'manual',
          line: lineOf(property),
          message: `This workspace switched scheduled publishing on or off with \`enabled: ${condition}\`, which the codemod can't evaluate for every environment. It decided from the value \`${condition}\` had when it ran. Check that \`${PLUGIN}()\` from \`${PLUGIN_PACKAGE}\` is in the workspace's \`plugins\` exactly where it should be, adding it conditionally if needed.`,
        })
      }
    }

    for (const [name, line] of readBindings) {
      if (!isRead(j, root, name)) {
        findings.push({
          action: 'manual',
          line,
          message: `Nothing reads \`${name}\` now that the \`scheduledPublishing\` option is gone. Delete it if nothing else needs it.`,
        })
      }
    }

    if (answer.kind === 'none') return findings

    // The name the plugin has in this file, imported only once a workspace gets the plugin. A
    // file that already uses the name, say for a const that held the old option, gets an alias.
    // A type-only import of the plugin keeps its name: `ensureImport` makes it a value import.
    const existing = importedNames(j, root, PLUGIN_PACKAGE, PLUGIN, {types: true})[0]
    let local = existing ?? PLUGIN
    if (!existing && isNameUsed(j, root, PLUGIN)) {
      local = `${PLUGIN}Plugin`
      for (let index = 2; isNameUsed(j, root, local); index++) local = `${PLUGIN}Plugin${index}`
    }
    const aliased = local !== PLUGIN && !existing
    let imported = false
    const callFor = (workspace?: ObjectExpression): CallExpression => {
      const format = workspace && formats.get(workspace)
      return j.callExpression(
        j.identifier(local),
        format
          ? [
              j.objectExpression([
                j.objectProperty(j.identifier('inputDateTimeFormat'), format as never),
              ]),
            ]
          : [],
      )
    }
    // On one line, for a message
    const callText = (workspace?: ObjectExpression) => {
      const format = workspace && formats.get(workspace)
      return `${local}(${format ? `{inputDateTimeFormat: ${j(format as never).toSource()}}` : ''})`
    }

    // A loaded workspace the codemod couldn't find gets a finding from `outside`, below
    if (workspaces.length === 0 && !decided) {
      return [
        ...findings,
        {
          action: 'manual',
          line: 0,
          message: `Add \`${callText()}\` from \`${PLUGIN_PACKAGE}\` to the \`plugins\` of every workspace that uses scheduled publishing, and set \`scheduledDrafts: {enabled: false}\` on it.`,
        },
      ]
    }

    // Decide every workspace first: one can spread in another, and inherits its plugins
    const named = new Set<string>()
    const wanted = new Set<ObjectExpression>()
    const undecided = new Set<ObjectExpression>()
    if (decided) {
      // A template stands for several workspaces, and gets the plugin only when all of them do
      const installs = new Map<ObjectExpression, boolean[]>()
      for (const {object, workspace} of studioWorkspaces) {
        if (object) {
          installs.set(object, [
            ...(installs.get(object) ?? []),
            workspace.scheduledPublishing.install,
          ])
        }
      }
      for (const [object, values] of installs) if (values.every(Boolean)) wanted.add(object)
      for (const {object, workspace} of studioWorkspaces) {
        if (!object || !workspace.scheduledPublishing.install || wanted.has(object)) continue
        findings.push({
          action: 'manual',
          line: lineOf(object),
          message: `The \`${workspace.name}\` workspace comes from code it shares with workspaces that don't keep scheduled publishing, so the codemod didn't add the plugin there. ${addPlugin(workspace)}`,
        })
      }
    } else {
      for (const workspace of workspaces) {
        const name = workspaceName(j, workspace, topLevel)
        if (name) named.add(name)
        if (answer.kind === 'names' && name === undefined) undecided.add(workspace)
        else if (answer.kind === 'all' || answer.names.has(name ?? '')) wanted.add(workspace)
      }
    }

    /** The workspace getting the plugin that this one takes its `plugins` from, if any. */
    const inheritedFrom = (object: ObjectExpression): ObjectExpression | undefined => {
      const source = keySource(j, object, 'plugins', topLevel)
      if (source.kind !== 'spread') return undefined
      return wanted.has(source.object) ? source.object : inheritedFrom(source.object)
    }

    for (const workspace of workspaces) {
      if (undecided.has(workspace)) {
        findings.push({
          action: 'manual',
          line: lineOf(workspace),
          message: `The codemod couldn't tell this workspace's name. If it uses scheduled publishing, add \`${callText(workspace)}\` from \`${PLUGIN_PACKAGE}\` to its \`plugins\`, and set \`scheduledDrafts: {enabled: false}\`.`,
        })
        continue
      }
      const parent = inheritedFrom(workspace)
      if (!wanted.has(workspace)) {
        if (parent) {
          findings.push({
            action: 'manual',
            line: lineOf(workspace),
            message: `This workspace takes its \`plugins\` from a workspace that gets \`${PLUGIN}()\`, so it has scheduled publishing too. If it shouldn't, give it its own \`plugins\` without it.`,
          })
        }
        continue
      }
      // It gets the plugin, and scheduled drafts turned off, through what it spreads in
      if (parent) continue

      const plugins = keySource(j, workspace, 'plugins', topLevel)

      const unreadable = `Add \`${callText(workspace)}\` to this workspace's \`plugins\`, and set \`scheduledDrafts: {enabled: false}\``
      let manual: string | undefined
      // Whether the plugins it already has include this one, where a spread hides that
      let presence: 'maybe' | 'no' | 'yes' = 'no'
      switch (plugins.kind) {
        case 'none': {
          workspace.properties.push(
            j.objectProperty(j.identifier('plugins'), j.arrayExpression([callFor(workspace)])),
          )
          break
        }
        case 'own': {
          const value = valueOf(plugins.property)
          presence = callsPlugin(j, value, local, topLevel)
          if (presence === 'yes') continue
          if (j.ArrayExpression.check(value)) value.elements.push(callFor(workspace))
          else manual = `${unreadable}: the codemod only edits a plain array.`
          break
        }
        case 'spread': {
          presence = callsPlugin(j, pluginsOf(j, plugins.object, topLevel), local, topLevel)
          if (presence === 'yes') continue
          // Keep the plugins the workspace spreads in, and add this one after them
          const spread = j.spreadElement(
            j.memberExpression(j.identifier(plugins.spread), j.identifier('plugins')),
          )
          workspace.properties.push(
            j.objectProperty(
              j.identifier('plugins'),
              j.arrayExpression([spread, callFor(workspace)]),
            ),
          )
          break
        }
        case 'unknown': {
          manual = `${unreadable}: it spreads in a value the codemod can't read, which may set \`plugins\`.`
          break
        }
      }
      if (manual) {
        findings.push({
          action: 'manual',
          line: lineOf(plugins.kind === 'own' ? plugins.property : workspace),
          message: manual,
        })
        continue
      }

      if (!imported) {
        ensureImport(j, root, PLUGIN_PACKAGE, PLUGIN, local)
        imported = true
      }

      // Scheduled drafts would show a second Schedule action next to the plugin's
      const drafts = optionAt(j, root, workspace, ['scheduledDrafts'], topLevel)
      const draftsEnabled =
        drafts && optionAt(j, root, workspace, ['scheduledDrafts', 'enabled'], topLevel)
      const draftsOff =
        draftsEnabled &&
        j.BooleanLiteral.check(valueOf(draftsEnabled.property)) &&
        !(valueOf(draftsEnabled.property) as {value: boolean}).value
      if (!drafts) {
        workspace.properties.push(
          j.objectProperty(
            j.identifier('scheduledDrafts'),
            j.objectExpression([
              j.objectProperty(j.identifier('enabled'), j.booleanLiteral(false)),
            ]),
          ),
        )
      }
      const aliasNote = aliased
        ? ` The file already uses the name \`${PLUGIN}\`, so the plugin is imported as \`${local}\`.`
        : ''
      findings.push({
        action: 'applied',
        line: lineOf(workspace),
        message: `Added \`${callText(workspace)}\` from \`${PLUGIN_PACKAGE}\` to the workspace's plugins${
          drafts
            ? draftsOff
              ? ". Scheduled drafts were already off, so the plugin's Schedule action is the only one."
              : '.'
            : ", and turned scheduled drafts off so the plugin's Schedule action is the only one."
        }${aliasNote}`,
      })
      // The loaded config would have shown a plugin a spread brings in, and skipped the workspace
      if (presence === 'maybe' && !decided) {
        findings.push({
          action: 'manual',
          line: lineOf(plugins.kind === 'own' ? plugins.property : workspace),
          message: `This workspace's \`plugins\` spread in a list the codemod can't read. If that list already has \`${PLUGIN}()\`, remove one of the two.`,
        })
      }
      if (drafts && !draftsOff) {
        findings.push({
          action: 'manual',
          line: lineOf(drafts.property),
          message:
            'This workspace sets `scheduledDrafts` without turning it off, so it shows two Schedule actions: scheduled drafts and the plugin. Set `scheduledDrafts: {enabled: false}` unless editors need both.',
        })
      }
    }

    if (answer.kind === 'names' && !decided) {
      for (const name of answer.names) {
        if (named.has(name)) continue
        findings.push({
          action: 'manual',
          line: 0,
          message: `No workspace in this file is named \`${name}\`. Add \`${PLUGIN}()\` from \`${PLUGIN_PACKAGE}\` to it wherever it's configured, and set \`scheduledDrafts: {enabled: false}\`.`,
        })
      }
    }

    return findings
  },
  outside: (workspace, {located}) => {
    const removeOption = workspace.paths.includes(PLUGIN)
      ? 'Remove its `scheduledPublishing` option, which Studio v7 ignores.'
      : undefined
    // `migrate` adds the plugin to a workspace it found, or says why it couldn't
    const add = workspace.scheduledPublishing.install && !located ? addPlugin(workspace) : undefined
    return [removeOption, add].filter(Boolean).join(' ') || undefined
  },
  pr: 17_102,
}
