export const APPLICATIONS_API_VERSION = 'vX'

interface LegacyApplication {
  appHost: string
  createdAt: string
  id: string
  title: string | null
  type: 'coreApp' | 'studio'
  updatedAt: string
  urlType: 'external' | 'internal'

  dashboardStatus?: 'default' | 'disabled' | 'unlisted'
  organizationId?: string | null
  projectId?: string | null
}

/** Reshapes a legacy `/user-applications` reply into an `/applications` reply. */
export function toApplicationsApiApplication(application: LegacyApplication) {
  const isExternal = application.urlType === 'external'

  return {
    createdAt: application.createdAt,
    externalUrl: isExternal ? application.appHost : null,
    id: application.id,
    organizationId: application.organizationId ?? 'test-org-id',
    slug: isExternal ? null : application.appHost,
    title: application.title ?? '',
    type: application.type,
    updatedAt: application.updatedAt,
    visibility: application.dashboardStatus ?? 'default',
    ...(application.type === 'studio' && application.projectId
      ? {config: {studio: {projectId: application.projectId}}}
      : {}),
  }
}

/** The `/applications` list reply for legacy-shaped applications. */
export function toApplicationsApiList(applications: LegacyApplication[]) {
  return {data: applications.map((application) => toApplicationsApiApplication(application))}
}
