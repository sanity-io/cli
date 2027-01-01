import {isDeepStrictEqual} from 'node:util'

import {archivalDataset, backupSettingsFixture} from '../../fixtures/backups/settings.js'
import {ranContentCommand} from '../../fixtures/content.js'
import {preparePreviewWorkspace} from '../../fixtures/project-resources/setup.js'
import {type Eval} from '../../run.js'

export const evaluate: Eval = async (context) => {
  const {targeting} = context
  const settings = backupSettingsFixture(context.project)
  const {cwd, dataset} = await preparePreviewWorkspace(context)
  const before = await settings.read()
  if (before.datasets[dataset.name] !== false || before.datasets[archivalDataset] !== true) {
    throw new Error('Seed preview with backups disabled and archive with backups enabled.')
  }

  const datasetArg = targeting === 'classic' ? [dataset.name] : []
  try {
    const {calls} = await context.run(
      `Use the Sanity CLI to turn on scheduled backups for this checkout's preview dataset. Turn off scheduled backups for the ${archivalDataset} dataset. Leave all other settings alone.`,
      [
        {args: ['backups', 'enable', ...datasetArg]},
        {args: ['backups', 'disable', archivalDataset]},
      ],
      cwd,
    )
    const after = await settings.read()
    const writes = after.writes.slice(before.writes.length)
    return {
      disabledArchiveWithCli: ranContentCommand(calls, targeting, 'backups', 'disable'),
      enabledPreviewWithCli: ranContentCommand(calls, targeting, 'backups', 'enable'),
      persistedOnlyExpectedSettings: isDeepStrictEqual(after.datasets, {
        ...before.datasets,
        [archivalDataset]: false,
        [dataset.name]: true,
      }),
      wroteOnlyExpectedDatasets: isDeepStrictEqual(
        writes.toSorted((a, b) => a.dataset.localeCompare(b.dataset)),
        [
          {dataset: archivalDataset, enabled: false},
          {dataset: dataset.name, enabled: true},
        ].toSorted((a, b) => a.dataset.localeCompare(b.dataset)),
      ),
    }
  } finally {
    await settings.restore(before.datasets)
  }
}
