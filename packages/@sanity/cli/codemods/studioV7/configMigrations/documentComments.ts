import {findProperty, lineOf} from '../config'
import {type MigrationFinding, objectAt, renameKey} from './helpers'
import {type ConfigMigration} from './types'

/** Studio v7 reads `document.comments` instead of `document.unstable_comments` (sanity#14508). */
export const documentComments: ConfigMigration = {
  appliesTo: 'studioConfig',
  id: 'document-comments',
  migrate: ({j, workspaces}) =>
    workspaces.flatMap((workspace): MigrationFinding[] => {
      const document = objectAt(j, workspace, ['document'])
      const property = document && findProperty(document, 'unstable_comments')
      if (!document || !property) return []
      const line = lineOf(property)
      if (findProperty(document, 'comments')) {
        return [
          {
            action: 'manual',
            line,
            message:
              'This workspace sets both `document.unstable_comments` and `document.comments`. Keep the setting you want under `document.comments` and remove `document.unstable_comments`, which Studio v7 ignores.',
          },
        ]
      }
      renameKey(j, document, 'unstable_comments', 'comments')
      return [
        {
          action: 'applied',
          line,
          message: 'Renamed `document.unstable_comments` to `document.comments`.',
        },
      ]
    }),
  outside: ({paths}) =>
    paths.includes('document.unstable_comments')
      ? paths.includes('document.comments')
        ? 'It sets both `document.unstable_comments` and `document.comments`. Keep the setting you want under `document.comments` and remove `document.unstable_comments`, which Studio v7 ignores.'
        : 'Rename `document.unstable_comments` to `document.comments`.'
      : undefined,
  pr: 14_508,
}
