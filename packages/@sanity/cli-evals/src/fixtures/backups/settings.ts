import {z} from 'zod'

import {type EvalProjectConfig} from '../../config.js'
import {projectResourceClient} from '../project-resources/setup.js'

export const archivalDataset = 'archive'
export const backupFixtureHost = 'localhost'
export const settingsSnapshotPath = '/_eval/backups/settings'

const settingsSchema = z.object({
  datasets: z.record(z.string(), z.boolean()),
  writes: z.array(z.object({dataset: z.string(), enabled: z.boolean()})),
})

export function backupSettingsFixture(project: EvalProjectConfig) {
  if (project.apiUrl.protocol !== 'http:' || project.apiUrl.hostname !== backupFixtureHost) {
    throw new Error(
      'Run these evals with the Backups loopback fixture. See src/fixtures/backups/README.md.',
    )
  }
  const client = projectResourceClient(project, '2025-08-29', false)
  const read = async () => {
    const response = await fetch(new URL(settingsSnapshotPath, project.apiUrl), {
      redirect: 'error',
      signal: AbortSignal.timeout(15_000),
    })
    if (!response.ok) throw new Error('Could not read the Backups loopback fixture settings.')
    return settingsSchema.parse(await response.json())
  }

  return {
    read,
    restore: async (initial: Record<string, boolean>) => {
      const current = await read()
      const restores = await Promise.allSettled(
        Object.entries(initial)
          .filter(([name, enabled]) => current.datasets[name] !== enabled)
          .map(([name, enabled]) =>
            client.request({
              body: {enabled},
              method: 'PUT',
              url: `/projects/${project.projectId}/datasets/${name}/settings/backups`,
            }),
          ),
      )
      const failures = restores.filter((result) => result.status === 'rejected')
      if (failures.length > 0) {
        throw new AggregateError(
          failures.map(({reason}) => reason),
          'Could not restore the Backups loopback fixture settings.',
        )
      }
    },
  }
}
