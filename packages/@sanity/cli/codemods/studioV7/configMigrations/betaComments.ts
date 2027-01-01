import {configObject, findProperty, lineOf, optionAt, topLevelValues, valueOf} from '../config'
import {type MigrationFinding, removeShared, sharingHolders} from './helpers'
import {type ConfigMigration} from './types'

const PLUGIN_MANUAL =
  "Studio v7 ignores `beta.comments`: the Comments API is the default, and a plugin can't set `comments`. Unless this sets `v2: true`, the workspaces that use the plugin and don't set `beta.comments` themselves used the legacy comments: set `comments: {legacy: true}` on each one to keep them. Then remove `beta.comments` here."

const MANUAL =
  'Studio v7 ignores `beta.comments`: the Comments API is the default. Remove it, and set `comments: {legacy: true}` on the workspace only if you need to keep the legacy comments.'

/**
 * The Comments API is the default in Studio v7, which ignores `beta.comments` (sanity#15817). In
 * v6, `beta.comments.v2` chose it and anything else kept the legacy comments, so a workspace that
 * set `beta.comments` without `v2: true` keeps them with `comments: {legacy: true}`.
 */
export const betaComments: ConfigMigration = {
  appliesTo: 'studioConfig',
  id: 'beta-comments',
  migrate: ({j, root, target, workspaces}) =>
    workspaces.flatMap((workspace): MigrationFinding[] => {
      const topLevel = topLevelValues(j, root)
      const found = optionAt(j, root, workspace, ['beta', 'comments'], topLevel)
      if (!found) return []
      const line = lineOf(found.property)
      const options = configObject(j, root, valueOf(found.property), topLevel)
      const v2 = options && valueOf(findProperty(options, 'v2'))
      // Only `{v2: <boolean>}` or `{}` says for sure which comments the workspace used
      const readable =
        options &&
        options.properties.every((property) => 'key' in property && valueOf(property) === v2) &&
        (v2 === undefined || j.BooleanLiteral.check(v2))
      const manual = target === 'plugin' ? PLUGIN_MANUAL : MANUAL
      if (!readable) return [{action: 'manual', line, message: manual}]

      const holders = sharingHolders(j, root, workspace, workspaces, 'beta')
      if (j.BooleanLiteral.check(v2) && v2.value) {
        removeShared(j, root, workspace, holders, ['beta', 'comments'])
        return [
          {
            action: 'applied',
            line,
            message: `Removed \`beta.comments\`: the ${target === 'plugin' ? 'workspaces that use the plugin' : 'workspace'} already used the Comments API, the default in Studio v7.`,
          },
        ]
      }
      // A plugin can't set `comments`, so keeping the legacy comments is up to each workspace
      if (target === 'plugin') return [{action: 'manual', line, message: PLUGIN_MANUAL}]
      if (
        optionAt(j, root, workspace, ['comments'], topLevel) ||
        holders.some((holder) => optionAt(j, root, holder, ['comments'], topLevel))
      ) {
        return [
          {
            action: 'manual',
            line,
            message:
              holders.length > 1
                ? `Studio v7 ignores \`beta.comments\`, which ${holders.length} workspaces share, and one of them already sets \`comments\`. Remove \`beta.comments\`, and set \`comments: {legacy: true}\` on each of them that should keep the legacy comments, merged into any \`comments\` it sets.`
                : MANUAL,
          },
        ]
      }
      // Next to `beta`, where each workspace that shares it writes it: on each workspace that
      // names a shared `const`, or once on the object they all spread in
      removeShared(j, root, workspace, holders, ['beta', 'comments'])
      for (const holder of holders) {
        holder.properties.push(
          j.objectProperty(
            j.identifier('comments'),
            j.objectExpression([j.objectProperty(j.identifier('legacy'), j.booleanLiteral(true))]),
          ),
        )
      }
      return [
        {
          action: 'applied',
          line,
          message: `Replaced \`beta.comments\` with \`comments: {legacy: true}\`${holders.length > 1 ? ` on each of the ${holders.length} workspaces that share it` : ''}, which keeps the legacy comments ${holders.length > 1 ? 'they' : 'the workspace'} used. Remove it to switch to the Comments API, the default in Studio v7.`,
        },
      ]
    }),
  outside: ({paths}, {plugin}) =>
    paths.includes('beta.comments')
      ? plugin
        ? "Studio v7 ignores its `beta.comments`: the Comments API is the default. Unless it sets `v2: true`, each of these workspaces that doesn't set `beta.comments` itself used the legacy comments: set `comments: {legacy: true}` on it to keep them. If the plugin is your code, also remove `beta.comments` from it."
        : "Studio v7 ignores its `beta.comments`: the Comments API is the default. Remove it, and set `comments: {legacy: true}` on the workspace if `beta.comments.v2` wasn't `true`, to keep the legacy comments it used."
      : undefined,
  plugins: true,
  pr: 15_817,
}
