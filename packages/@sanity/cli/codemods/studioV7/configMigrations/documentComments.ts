import {lineOf, optionAt} from '../config'
import {type MigrationFinding, renameKey} from './helpers'
import {type ConfigMigration} from './types'

/** Studio v7 reads `document.comments` instead of `document.unstable_comments` (sanity#14508). */
export const documentComments: ConfigMigration = {
  appliesTo: 'studioConfig',
  id: 'document-comments',
  migrate: ({j, root, target, workspaces}) =>
    workspaces.flatMap((workspace): MigrationFinding[] => {
      const property = optionAt(j, root, workspace, ['document', 'unstable_comments'])?.property
      if (!property) return []
      const line = lineOf(property)
      if (optionAt(j, root, workspace, ['document', 'comments'])) {
        return [
          {
            action: 'manual',
            line,
            message: `This ${target} sets both \`document.unstable_comments\` and \`document.comments\`. Keep the setting you want under \`document.comments\` and remove \`document.unstable_comments\`, which Studio v7 ignores.`,
          },
        ]
      }
      renameKey(j, root, workspace, ['document', 'unstable_comments'], 'comments')
      return [
        {
          action: 'applied',
          line,
          message: 'Renamed `document.unstable_comments` to `document.comments`.',
        },
      ]
    }),
  outside: ({paths}, {plugin}) =>
    paths.includes('document.unstable_comments')
      ? plugin
        ? 'Studio v7 ignores its `document.unstable_comments`. If the plugin is your code, rename it to `document.comments`. If it comes from a package, update the package, or set `document.comments` on the workspace, which wins over a plugin.'
        : paths.includes('document.comments')
          ? 'It sets both `document.unstable_comments` and `document.comments`. Keep the setting you want under `document.comments` and remove `document.unstable_comments`, which Studio v7 ignores.'
          : 'Rename `document.unstable_comments` to `document.comments`.'
      : undefined,
  plugins: true,
  pr: 14_508,
}
