import {removeNested} from './helpers'
import {type ConfigMigration} from './types'

/** Studio v7 drops the `beta.form` and `beta.create` options, which did nothing (sanity#16297). */
export const betaFormCreate: ConfigMigration = {
  appliesTo: 'studioConfig',
  id: 'beta-form-create',
  migrate: ({j, root, workspaces}) =>
    workspaces.flatMap((workspace) =>
      ['form', 'create'].flatMap((key) => {
        const line = removeNested(j, root, workspace, ['beta', key])
        return line === undefined
          ? []
          : [
              {
                action: 'applied' as const,
                line,
                message: `Removed \`beta.${key}\`, which Studio v7 doesn't read.`,
              },
            ]
      }),
    ),
  outside: ({paths}) => {
    const set = ['form', 'create'].filter((key) => paths.includes(`beta.${key}`))
    return set.length > 0
      ? `Remove ${set.map((key) => `\`beta.${key}\``).join(' and ')}, which Studio v7 doesn't read.`
      : undefined
  },
  pr: 16_297,
}
