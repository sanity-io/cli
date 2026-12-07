import {lineOf, optionAt} from '../config'
import {type ConfigMigration} from './types'

/** The Comments API is the default in Studio v7, which ignores `beta.comments` (sanity#15817). */
export const betaComments: ConfigMigration = {
  appliesTo: 'studioConfig',
  id: 'beta-comments',
  migrate: ({j, root, workspaces}) =>
    workspaces.flatMap((workspace) => {
      const property = optionAt(j, root, workspace, ['beta', 'comments'])?.property
      return property
        ? [
            {
              action: 'manual',
              line: lineOf(property),
              message:
                'Studio v7 ignores `beta.comments`: the Comments API is the default. Remove it, and set `comments: {legacy: true}` on the workspace only if you need to keep the legacy comments.',
            },
          ]
        : []
    }),
  outside: ({paths}) =>
    paths.includes('beta.comments')
      ? 'Studio v7 ignores its `beta.comments`: the Comments API is the default. Remove it, and set `comments: {legacy: true}` on the workspace only if you need to keep the legacy comments.'
      : undefined,
  pr: 15_817,
}
