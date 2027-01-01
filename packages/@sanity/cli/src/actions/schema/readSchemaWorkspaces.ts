import {studioWorkerTask} from '@sanity/cli-core'
import {type Workspace} from 'sanity'

import {type UniqWorkspaceWorkerData} from './types.js'

export function readSchemaWorkspaces({
  configPath,
  dataset,
  workDir,
}: UniqWorkspaceWorkerData & {workDir: string}) {
  return studioWorkerTask<Pick<Workspace, 'dataset' | 'name' | 'projectId'>[]>(
    new URL('uniqueWorkspaces.worker.js', import.meta.url),
    {
      name: 'uniqueWorkspaces',
      studioRootPath: workDir,
      workerData: {configPath, dataset} satisfies UniqWorkspaceWorkerData,
    },
  )
}
