import {removeNested} from './helpers'
import {type ConfigMigration} from './types'

/** Document history always uses the events API in Studio v7 (sanity#13545). */
export const eventsApiDocuments: ConfigMigration = {
  appliesTo: 'studioConfig',
  id: 'events-api-documents',
  migrate: ({j, workspaces}) =>
    workspaces.flatMap((workspace) => {
      const line = removeNested(j, workspace, ['beta', 'eventsAPI', 'documents'])
      return line === undefined
        ? []
        : [
            {
              action: 'applied',
              line,
              message:
                'Removed `beta.eventsAPI.documents`: document history always uses the events API in Studio v7.',
            },
          ]
    }),
  pr: 13_545,
}
