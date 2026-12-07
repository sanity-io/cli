// jscodeshift runs transforms from its own install
/* oxlint-disable n-js/no-unpublished-import */
import {type CallExpression, type JSCodeshift, type ObjectExpression} from 'jscodeshift'

import {
  ensureImport,
  findProperty,
  importedNames,
  isTemplate,
  keySource,
  lineOf,
  orderedWorkspaces,
  removeProperty,
  resolveObject,
  topLevelValues,
  valueOf,
} from '../config'
import {isNameUsed, isRead} from '../imports'
import {type ConfigMigration} from './types'

const PLUGIN_PACKAGE = '@sanity/scheduled-publishing'
const PLUGIN = 'scheduledPublishing'

type Findings = ReturnType<ConfigMigration['migrate']>

/** `all`, `none`, or the names of the workspaces that use scheduled publishing. */
type Answer = {kind: 'all'} | {kind: 'names'; names: Set<string>} | {kind: 'none'}

/**
 * What `prepare` decided for one workspace of the loaded config, in the config's order. `name` is
 * the workspace's name at runtime, which may come from a variable the transform can't read.
 */
export interface WorkspaceDecision {
  index: number
  install: boolean
  name: string
}

/** The decisions `prepare` passes as the `scheduledPublishingWorkspaces` option, if any. */
export function parseDecisions(value: unknown): WorkspaceDecision[] | undefined {
  if (typeof value !== 'string' || !value) return undefined
  const parsed: unknown = JSON.parse(value)
  return Array.isArray(parsed) ? (parsed as WorkspaceDecision[]) : undefined
}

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

function stringValue(j: JSCodeshift, node: unknown): string | undefined {
  return j.StringLiteral.check(node) || j.Literal.check(node)
    ? typeof node.value === 'string'
      ? node.value
      : undefined
    : undefined
}

/** A workspace's `name`: a string literal, or a top-level `const` holding one, own or spread in. */
function workspaceName(
  j: JSCodeshift,
  workspace: ObjectExpression,
  topLevel: ReturnType<typeof topLevelValues>,
): string | undefined {
  const source = keySource(j, workspace, 'name', topLevel)
  const property =
    source.kind === 'own'
      ? source.property
      : source.kind === 'spread'
        ? findProperty(source.object, 'name')
        : undefined
  const value = valueOf(property)
  // In a template, a name that isn't a literal is usually the function's parameter
  if (isTemplate(workspace) && !stringValue(j, value)) return undefined
  return (
    stringValue(j, value) ??
    (j.Identifier.check(value) ? stringValue(j, topLevel.values.get(value.name)) : undefined)
  )
}

/**
 * Finds the object each decision is about. By name first; then, with one workspace on each side,
 * that one; then by position, when the config spells out every workspace. A template object
 * stands for several workspaces, and gets the plugin only when every one of them does. Returns
 * the objects that get the plugin, and the decisions to install that it can't apply, with why.
 */
function matchDecisions(
  j: JSCodeshift,
  decisions: WorkspaceDecision[],
  workspaces: ObjectExpression[],
  ordered: ObjectExpression[] | undefined,
  topLevel: ReturnType<typeof topLevelValues>,
): {
  unmatched: {decision: WorkspaceDecision; shared: boolean}[]
  wanted: Set<ObjectExpression>
} {
  const byName = new Map<string, ObjectExpression>()
  for (const workspace of workspaces) {
    const name = workspaceName(j, workspace, topLevel)
    if (name !== undefined) byName.set(name, workspace)
  }
  const objectOf = (decision: WorkspaceDecision) =>
    byName.get(decision.name) ??
    (decisions.length === 1 && workspaces.length === 1 ? workspaces[0] : undefined) ??
    (ordered?.length === decisions.length ? ordered[decision.index] : undefined)

  const decided = new Map<ObjectExpression, WorkspaceDecision[]>()
  for (const decision of decisions) {
    const object = objectOf(decision)
    if (object) decided.set(object, [...(decided.get(object) ?? []), decision])
  }
  const wanted = new Set<ObjectExpression>()
  const unmatched: {decision: WorkspaceDecision; shared: boolean}[] = []
  for (const decision of decisions) {
    if (!decision.install) continue
    const object = objectOf(decision)
    if (!object) {
      unmatched.push({decision, shared: false})
    } else if (decided.get(object)!.every((other) => other.install)) {
      wanted.add(object)
    } else {
      unmatched.push({decision, shared: true})
    }
  }
  return {unmatched, wanted}
}

/** Whether a plugins array already calls the plugin under its local name. */
function callsPlugin(j: JSCodeshift, plugins: unknown, local: string): boolean {
  return (
    j.ArrayExpression.check(plugins) &&
    plugins.elements.some(
      (element) =>
        j.CallExpression.check(element) &&
        j.Identifier.check(element.callee) &&
        element.callee.name === local,
    )
  )
}

/**
 * Studio v7 drops legacy scheduled publishing and ignores the `scheduledPublishing` workspace
 * option (sanity#16702, sanity#17102), so the option goes from every workspace. Workspaces that
 * used it get the plugin, which `finalize` installs. `prepare` decides which, per workspace of the
 * loaded config (`scheduledPublishingWorkspaces`), or takes the user's answer as given
 * (`scheduledPublishing`: `all`, `none`, or workspace names). A workspace that gets the plugin
 * keeps its `inputDateTimeFormat`, and has scheduled drafts turned off so the plugin's Schedule
 * action is the one the studio shows.
 */
export const scheduledPublishing: ConfigMigration = {
  appliesTo: 'studioConfig',
  id: 'scheduled-publishing',
  migrate: ({j, options, root, workspaces}) => {
    const findings: Findings = []
    const decisions = parseDecisions(options.scheduledPublishingWorkspaces)
    const answer: Answer = decisions
      ? decisions.some((decision) => decision.install)
        ? {kind: 'names', names: new Set()}
        : {kind: 'none'}
      : parseAnswer(options.scheduledPublishing)
    const topLevel = topLevelValues(j, root)
    const formats = new Map<ObjectExpression, unknown>()
    // Bindings the removed options read (a const, an import), which may have no other use now
    const readBindings = new Map<string, number>()

    for (const workspace of workspaces) {
      const removed = removeProperty(workspace, PLUGIN)
      if (!removed) continue
      const value = valueOf(removed)
      // The option may be written inline, or name a top-level const (`scheduledPublishing,`)
      const object = resolveObject(j, value, topLevel)
      if (object) {
        const format = valueOf(findProperty(object, 'inputDateTimeFormat'))
        if (format) formats.set(workspace, format)
      }
      if (j.Identifier.check(value)) readBindings.set(value.name, lineOf(removed))
      findings.push({
        action: 'applied',
        line: lineOf(removed),
        message: 'Removed the `scheduledPublishing` option, which Studio v7 ignores.',
      })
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
    const existing = importedNames(j, root, PLUGIN_PACKAGE, PLUGIN)[0]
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

    // With decisions, each workspace that matches no object gets a finding of its own, below
    if (workspaces.length === 0 && !decisions) {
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
    let wanted = new Set<ObjectExpression>()
    const undecided = new Set<ObjectExpression>()
    if (decisions) {
      const matched = matchDecisions(j, decisions, workspaces, orderedWorkspaces(j, root), topLevel)
      wanted = matched.wanted
      for (const {decision, shared} of matched.unmatched) {
        findings.push({
          action: 'manual',
          line: 0,
          message: `${
            shared
              ? `The \`${decision.name}\` workspace comes from code it shares with workspaces that don't keep scheduled publishing, so the codemod didn't add the plugin there.`
              : `The codemod couldn't find the \`${decision.name}\` workspace in this file.`
          } Add \`${PLUGIN}()\` from \`${PLUGIN_PACKAGE}\` to its \`plugins\`, keeping its \`inputDateTimeFormat\` if it set one, and set \`scheduledDrafts: {enabled: false}\` on it.`,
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
      switch (plugins.kind) {
        case 'none': {
          workspace.properties.push(
            j.objectProperty(j.identifier('plugins'), j.arrayExpression([callFor(workspace)])),
          )
          break
        }
        case 'own': {
          const value = valueOf(plugins.property)
          if (callsPlugin(j, value, local)) continue
          if (j.ArrayExpression.check(value)) value.elements.push(callFor(workspace))
          else manual = `${unreadable}: the codemod only edits a plain array.`
          break
        }
        case 'spread': {
          if (callsPlugin(j, valueOf(findProperty(plugins.object, 'plugins')), local)) continue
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
      if (!findProperty(workspace, 'scheduledDrafts')) {
        workspace.properties.push(
          j.objectProperty(
            j.identifier('scheduledDrafts'),
            j.objectExpression([
              j.objectProperty(j.identifier('enabled'), j.booleanLiteral(false)),
            ]),
          ),
        )
      }
      findings.push({
        action: 'applied',
        line: lineOf(workspace),
        message: `Added \`${callText(workspace)}\` from \`${PLUGIN_PACKAGE}\` to the workspace's plugins, and turned scheduled drafts off so the plugin's Schedule action is the only one.${aliased ? ` The file already uses the name \`${PLUGIN}\`, so the plugin is imported as \`${local}\`.` : ''}`,
      })
    }

    if (answer.kind === 'names' && !decisions) {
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
  pr: 17_102,
}
