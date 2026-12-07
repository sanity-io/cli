import {lineOf, optionAt} from '../config'
import {type MigrationFinding, renameKey} from './helpers'
import {type ConfigMigration} from './types'

/** Studio v7 reads `tasks` instead of the deprecated `unstable_tasks` alias (sanity#16302). */
export const unstableTasks: ConfigMigration = {
  appliesTo: 'studioConfig',
  id: 'unstable-tasks',
  migrate: ({j, root, workspaces}) =>
    workspaces.flatMap((workspace): MigrationFinding[] => {
      const property = optionAt(j, root, workspace, ['unstable_tasks'])?.property
      if (!property) return []
      const line = lineOf(property)
      if (optionAt(j, root, workspace, ['tasks'])) {
        return [
          {
            action: 'manual',
            line,
            message:
              'This workspace sets both `unstable_tasks` and `tasks`. Keep the setting you want under `tasks` and remove `unstable_tasks`, which Studio v7 ignores.',
          },
        ]
      }
      renameKey(j, root, workspace, ['unstable_tasks'], 'tasks')
      return [{action: 'applied', line, message: 'Renamed `unstable_tasks` to `tasks`.'}]
    }),
  outside: ({paths}) =>
    paths.includes('unstable_tasks')
      ? paths.includes('tasks')
        ? 'It sets both `unstable_tasks` and `tasks`. Keep the setting you want under `tasks` and remove `unstable_tasks`, which Studio v7 ignores.'
        : 'Rename `unstable_tasks` to `tasks`.'
      : undefined,
  pr: 16_302,
}
