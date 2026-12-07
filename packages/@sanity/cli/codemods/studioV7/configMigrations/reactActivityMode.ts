import {lineOf, optionAt} from '../config'
import {type MigrationFinding, removeNested} from './helpers'
import {type ConfigMigration} from './types'

/** `reactActivityMode` moved out of `beta` to the workspace in Studio v7 (sanity#16209). */
export const reactActivityMode: ConfigMigration = {
  appliesTo: 'studioConfig',
  id: 'react-activity-mode',
  migrate: ({j, root, workspaces}) =>
    workspaces.flatMap((workspace): MigrationFinding[] => {
      const property = optionAt(j, root, workspace, ['beta', 'reactActivityMode'])?.property
      // Move it next to `beta`, where that's written: a const several workspaces share, say
      const betaHolder = optionAt(j, root, workspace, ['beta'])?.holder
      if (!property || !betaHolder) return []
      const line = lineOf(property)
      if (optionAt(j, root, workspace, ['reactActivityMode'])) {
        return [
          {
            action: 'manual',
            line,
            message:
              'This workspace sets both `beta.reactActivityMode` and `reactActivityMode`. Keep the setting you want in `reactActivityMode` and remove `beta.reactActivityMode`, which Studio v7 ignores.',
          },
        ]
      }
      removeNested(j, root, workspace, ['beta', 'reactActivityMode'])
      betaHolder.properties.push(property)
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
