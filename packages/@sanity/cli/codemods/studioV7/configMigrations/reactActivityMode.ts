import {findProperty, lineOf} from '../config'
import {type MigrationFinding, objectAt, removeNested} from './helpers'
import {type ConfigMigration} from './types'

/** `reactActivityMode` moved out of `beta` to the workspace in Studio v7 (sanity#16209). */
export const reactActivityMode: ConfigMigration = {
  appliesTo: 'studioConfig',
  id: 'react-activity-mode',
  migrate: ({j, workspaces}) =>
    workspaces.flatMap((workspace): MigrationFinding[] => {
      const beta = objectAt(j, workspace, ['beta'])
      const property = beta && findProperty(beta, 'reactActivityMode')
      if (!property) return []
      const line = lineOf(property)
      if (findProperty(workspace, 'reactActivityMode')) {
        return [
          {
            action: 'manual',
            line,
            message:
              'This workspace sets both `beta.reactActivityMode` and `reactActivityMode`. Keep the setting you want in `reactActivityMode` and remove `beta.reactActivityMode`, which Studio v7 ignores.',
          },
        ]
      }
      removeNested(j, workspace, ['beta', 'reactActivityMode'])
      workspace.properties.push(property)
      return [
        {
          action: 'applied',
          line,
          message: 'Moved `beta.reactActivityMode` to `reactActivityMode` on the workspace.',
        },
      ]
    }),
  outside: ({paths}) =>
    paths.includes('beta.reactActivityMode')
      ? paths.includes('reactActivityMode')
        ? 'It sets both `beta.reactActivityMode` and `reactActivityMode`. Keep the setting you want in `reactActivityMode` and remove `beta.reactActivityMode`, which Studio v7 ignores.'
        : 'Move `beta.reactActivityMode` to `reactActivityMode` on the workspace.'
      : undefined,
  pr: 16_209,
}
