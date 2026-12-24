import {type CurrentUser} from '@sanity/sdk'
import {type DashboardApplication, type View} from '@sanity/sdk/dashboard'

interface ApplicationsContext {
  applications: readonly DashboardApplication[]
  currentUser: CurrentUser
}

interface DefineDashboardConfigInput {
  applications?: {
    hidden?: (
      references: readonly DashboardApplication['reference'][],
      context: ApplicationsContext,
    ) => readonly DashboardApplication['reference'][]
    visible?: (
      references: readonly DashboardApplication['reference'][],
      context: ApplicationsContext,
    ) => readonly DashboardApplication['reference'][]
  }
  views?: (views: readonly View[], context: {currentUser: CurrentUser}) => readonly View[]
}

export function defineDashboardConfig(
  config: DefineDashboardConfigInput,
): DefineDashboardConfigInput {
  return config
}
