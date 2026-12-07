import {removeNested} from './helpers'
import {type ConfigMigration} from './types'

/** Document history always uses the events API in Studio v7 (sanity#13545). */
export const eventsApiDocuments: ConfigMigration = {
  appliesTo: 'studioConfig',
  id: 'events-api-documents',
  migrate: ({j, root, workspaces}) =>
    workspaces.flatMap((workspace) => {
      const line = removeNested(j, root, workspace, ['beta', 'eventsAPI', 'documents'])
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
  outside: ({paths}) =>
    paths.includes('beta.eventsAPI.documents')
      ? 'Remove `beta.eventsAPI.documents`: document history always uses the events API in Studio v7.'
      : undefined,
  pr: 13_545,
}
