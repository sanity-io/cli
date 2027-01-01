import {lineOf, optionAt} from '../config'
import {copyNode, type MigrationFinding, removeShared, sharingHolders} from './helpers'
import {type ConfigMigration} from './types'

/** `reactActivityMode` moved out of `beta` to the workspace in Studio v7 (sanity#16209). */
export const reactActivityMode: ConfigMigration = {
  appliesTo: 'studioConfig',
  id: 'react-activity-mode',
  migrate: ({j, root, target, workspaces}) =>
    workspaces.flatMap((workspace): MigrationFinding[] => {
      const property = optionAt(j, root, workspace, ['beta', 'reactActivityMode'])?.property
      // Next to `beta`, where each workspace that shares it writes it: on each workspace that
      // names a shared `const`, or once on the object they all spread in
      const holders = sharingHolders(j, root, workspace, workspaces, 'beta')
      if (!property || holders.length === 0) return []
      const line = lineOf(property)
      const shared = holders.length > 1
      if (
        optionAt(j, root, workspace, ['reactActivityMode']) ||
        holders.some((holder) => optionAt(j, root, holder, ['reactActivityMode']))
      ) {
        return [
          {
            action: 'manual',
            line,
            message: shared
              ? 'A workspace that shares this `beta` already sets `reactActivityMode`. Set `reactActivityMode` on each workspace that shares it, keeping the setting each one needs, and remove `beta.reactActivityMode`, which Studio v7 ignores.'
              : `This ${target} sets both \`beta.reactActivityMode\` and \`reactActivityMode\`. Keep the setting you want in \`reactActivityMode\` and remove \`beta.reactActivityMode\`, which Studio v7 ignores.`,
          },
        ]
      }
      removeShared(j, root, workspace, holders, ['beta', 'reactActivityMode'])
      for (const [index, holder] of holders.entries()) {
        holder.properties.push(index === 0 ? property : copyNode(property))
      }
      return [
        {
          action: 'applied',
          line,
          message: shared
            ? `Moved \`beta.reactActivityMode\` to \`reactActivityMode\` on each of the ${holders.length} workspaces that share it.`
            : `Moved \`beta.reactActivityMode\` to \`reactActivityMode\` on the ${target}.`,
        },
      ]
    }),
  outside: ({paths}, {plugin}) =>
    paths.includes('beta.reactActivityMode')
      ? plugin
        ? 'Studio v7 ignores its `beta.reactActivityMode`. If the plugin is your code, move it to `reactActivityMode` on the plugin. If it comes from a package, update the package, or set `reactActivityMode` on the workspace, which wins over a plugin.'
        : paths.includes('reactActivityMode')
          ? 'It sets both `beta.reactActivityMode` and `reactActivityMode`. Keep the setting you want in `reactActivityMode` and remove `beta.reactActivityMode`, which Studio v7 ignores.'
          : 'Move `beta.reactActivityMode` to `reactActivityMode` on the workspace.'
      : undefined,
  plugins: true,
  pr: 16_209,
}
