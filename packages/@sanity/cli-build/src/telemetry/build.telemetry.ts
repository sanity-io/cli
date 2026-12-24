import {defineTrace} from '@sanity/telemetry'

import {type ExportUsage} from '../actions/build/exportUsage/types.js'

export interface StudioExportUsageData extends ExportUsage {
  autoUpdates: boolean
  calledFromDeploy: boolean

  appId?: string
  organizationId?: string
}

export const StudioExportUsageTrace = defineTrace<StudioExportUsageData>({
  description:
    'Sanity internals and deprecated exports imported by a Studio build, attributed to the project or npm package importing them',
  name: 'Studio Export Usage',
  version: 0,
})

export const StudioBuildTrace = defineTrace<{outputSize: number}>({
  description: 'A Studio build completed',
  name: 'Studio Build Completed',
  version: 0,
})

export const AppBuildTrace = defineTrace<{outputSize: number}>({
  description: 'An App build completed',
  name: 'App Build Completed',
  version: 0,
})
