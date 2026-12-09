import {PassThrough, type Readable} from 'node:stream'

import {type CoreAppManifest} from '@sanity/cli-build/_internal/manifest'
import {type AppVisibility, debug, getGlobalCliClient} from '@sanity/cli-core'
import FormData from 'form-data'
import {type StudioManifest} from 'sanity'

export const USER_APPLICATIONS_API_VERSION = 'v2024-08-01'

/** The applications API is only on the experimental API version. */
const APPLICATIONS_API_VERSION = 'vX'

/** Matches both comma-separated clauses of the experimental API version warning header. */
const EXPERIMENTAL_API_WARNING = /experimental API version|will change without warning/

interface ActiveDeployment {
  createdAt: string
  deployedAt: string
  deployedBy: string
  isActiveDeployment: boolean
  isAutoUpdating: boolean | null
  size: string | null
  updatedAt: string
  version: string
}

export interface UserApplication {
  appHost: string
  createdAt: string
  id: string
  organizationId: string | null
  projectId: string | null
  title: string | null
  type: 'coreApp' | 'studio'
  updatedAt: string
  urlType: 'external' | 'internal'

  activeDeployment?: ActiveDeployment | null
  /** Dashboard visibility. Defaults to `default` server-side when unset. */
  dashboardStatus?: AppVisibility
}

/** A core app always belongs to an organization. */
export interface UserApplicationResolved extends UserApplication {
  organizationId: string
  type: 'coreApp'
}

/** An application as returned by the applications API. */
interface ApplicationsApiApplication {
  createdAt: string
  externalUrl: string | null
  id: string
  organizationId: string
  slug: string | null
  title: string
  type: 'coreApp' | 'studio'
  updatedAt: string
  visibility: AppVisibility

  config?: {studio?: {isDefaultForDeployment?: boolean; projectId: string}}
}

interface ApplicationsApiList {
  data: ApplicationsApiApplication[]
}

async function getApplicationsClient() {
  return getGlobalCliClient({
    apiVersion: APPLICATIONS_API_VERSION,
    ignoreWarnings: EXPERIMENTAL_API_WARNING,
    requireUser: true,
  })
}

/**
 * Maps an applications API response to the legacy `UserApplication` shape.
 *
 * Create and update still use the legacy `user-applications` endpoints and return that shape,
 * so reads are mapped to match it. Remove this once the legacy create and update paths are
 * removed in a major release.
 * Workbench deploys and undeploys don't use it: they go through `@sanity/workbench-cli`.
 */
function toUserApplication(application: ApplicationsApiApplication): UserApplication {
  const isExternal = application.externalUrl !== null
  const isStudio = application.type === 'studio'

  return {
    appHost: application.externalUrl ?? application.slug ?? '',
    createdAt: application.createdAt,
    dashboardStatus: application.visibility,
    id: application.id,
    organizationId: application.organizationId,
    projectId: isStudio ? (application.config?.studio?.projectId ?? null) : null,
    title: application.title || null,
    type: application.type,
    updatedAt: application.updatedAt,
    urlType: isExternal ? 'external' : 'internal',
  }
}

/** A host with a protocol is an external studio's URL, anything else is a hosted studio's slug. */
function getHostFilter(appHost: string): {externalUrl: string} | {slug: string} {
  return /^https?:\/\//i.test(appHost) ? {externalUrl: appHost} : {slug: appHost}
}

type GetUserApplicationOptions =
  | {appHost?: never; appId: string; isSdkApp: true; projectId?: never}
  | {appHost?: string; appId?: string; isSdkApp: false; projectId: string}

export async function getUserApplication(options: {
  appHost?: never
  appId: string
  isSdkApp: true
  projectId?: never
}): Promise<UserApplicationResolved | null>
export async function getUserApplication(options: {
  appHost?: string
  appId?: string
  isSdkApp: false
  projectId: string
}): Promise<UserApplication | null>
export async function getUserApplication({
  appHost,
  appId,
  isSdkApp,
  projectId,
}: GetUserApplicationOptions): Promise<UserApplication | null> {
  const client = await getApplicationsClient()

  try {
    if (appId) {
      // Studios are read through their project, so the API answers 404 for any other project.
      const application = await client.request<ApplicationsApiApplication>({
        query: {include: 'config.studio'},
        url: isSdkApp ? `/applications/${appId}` : `/projects/${projectId}/applications/${appId}`,
      })

      // Lookups by ID can return any application type, so check it is the type being asked for.
      return application.type === (isSdkApp ? 'coreApp' : 'studio')
        ? toUserApplication(application)
        : null
    }

    // In practice, this function isn't called if we don't have at least one of appHost or appId,
    // so the default case won't be called. But leaving this in for now (from old CLI code) just in case.
    const {data} = await client.request<ApplicationsApiList>({
      query: {
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        type: 'studio',
        ...(appHost ? getHostFilter(appHost) : {}),
      },
      url: `/projects/${projectId}/applications`,
    })

    const application = appHost
      ? data[0]
      : data.find((candidate) => candidate.config?.studio?.isDefaultForDeployment)

    return application ? toUserApplication(application) : null
  } catch (err) {
    if (err?.statusCode === 404) {
      return null
    }

    debug('Error getting user application', err)
    throw err
  }
}

interface DeleteUserApplicationOptions {
  applicationId: string
}

/**
 * Deletes a legacy or workbench application via the applications API.
 *
 * Kept separate from workbench-cli's `deleteApplication` so changes here can't affect workbench
 * deploy or undeploy. Differences: a 404 fails here (the app was just found, so a 404 means
 * something is wrong), and the experimental API warning is hidden only for this call.
 */
export async function deleteUserApplication({
  applicationId,
}: DeleteUserApplicationOptions): Promise<void> {
  const client = await getApplicationsClient()

  await client.request({
    method: 'DELETE',
    url: `/applications/${applicationId}`,
  })
}

interface UpdateUserApplicationBody {
  dashboardStatus?: AppVisibility
  title?: string
}

interface UpdateUserApplicationOptions {
  applicationId: string
  // Updating studio properties requires further UX thought
  // (because of workspaces et al.)
  appType: 'coreApp'
  body: UpdateUserApplicationBody
}

export async function updateUserApplication({
  applicationId,
  appType,
  body,
}: UpdateUserApplicationOptions): Promise<UserApplicationResolved> {
  const client = await getGlobalCliClient({
    apiVersion: USER_APPLICATIONS_API_VERSION,
    requireUser: true,
  })

  return client.request({
    body,
    method: 'PATCH',
    query: {appType},
    url: `/user-applications/${applicationId}`,
  })
}

export async function getUserApplications(options: {
  appType: 'studio'
  projectId: string
}): Promise<UserApplication[]>
export async function getUserApplications(options: {
  appType: 'coreApp'
  organizationId: string
}): Promise<UserApplicationResolved[]>
export async function getUserApplications(
  options:
    | {
        appType: 'coreApp'
        organizationId?: string
      }
    | {
        appType: 'studio'
        projectId?: string
      },
): Promise<UserApplication[] | null> {
  const {appType} = options
  const client = await getApplicationsClient()

  if (appType === 'studio') {
    const {projectId} = options as {appType: 'studio'; projectId?: string}
    const {data} = await client.request<ApplicationsApiList>({
      query: {include: 'config.studio', legacy: 'only', limit: 'none', type: 'studio'},
      url: `/projects/${projectId}/applications`,
    })
    return data.map((application) => toUserApplication(application))
  }

  const {organizationId} = options as {appType: 'coreApp'; organizationId?: string}

  try {
    const {data} = await client.request<ApplicationsApiList>({
      query: {legacy: 'only', limit: 'none', organizationId: organizationId!, type: 'coreApp'},
      url: '/applications',
    })
    return data.map((application) => toUserApplication(application))
  } catch (error) {
    // User doesn't have permission to view applications for the org,
    // or the organization ID doesn’t exist
    if (error?.statusCode === 403) {
      throw error
    }

    debug('Error finding user applications', error)
    return null
  }
}

export async function createUserApplication(options: {
  appType: 'coreApp'
  body: Pick<UserApplication, 'appHost' | 'type' | 'urlType'> & {
    dashboardStatus?: AppVisibility
    title?: string
  }
  organizationId?: string
}): Promise<UserApplicationResolved>
export async function createUserApplication(options: {
  appType: 'studio'
  body: Pick<UserApplication, 'appHost' | 'type' | 'urlType'> & {
    dashboardStatus?: AppVisibility
    title?: string
  }
  projectId: string
}): Promise<UserApplication>
export async function createUserApplication(options: {
  appType: 'coreApp' | 'studio'
  body: Pick<UserApplication, 'appHost' | 'type' | 'urlType'> & {
    dashboardStatus?: AppVisibility
    title?: string
  }
  organizationId?: string
  projectId?: string
}): Promise<UserApplication> {
  const {appType, body} = options

  const client = await getGlobalCliClient({
    apiVersion: USER_APPLICATIONS_API_VERSION,
    requireUser: true,
  })

  let url
  let query

  // If we have an organizationId, we're creating a core app
  if (appType === 'coreApp') {
    const {organizationId} = options as {appType: 'coreApp'; organizationId?: string}
    url = '/user-applications'
    query = {appType: 'coreApp', organizationId: organizationId!}
  } else {
    const {projectId} = options as {appType: 'studio'; projectId?: string}
    url = `/projects/${projectId}/user-applications`
    query = {appType: 'studio'}
  }

  return client.request({body, method: 'POST', query, url})
}

interface CreateDeploymentOptions {
  applicationId: string
  isAutoUpdating: boolean
  version: string

  isApp?: boolean

  manifest?: CoreAppManifest | StudioManifest | null

  projectId?: string

  tarball?: Readable
}

export async function createDeployment({
  applicationId,
  isApp,
  isAutoUpdating,
  manifest,
  projectId,
  tarball,
  version,
}: CreateDeploymentOptions): Promise<{location: string}> {
  const client = await getGlobalCliClient({
    apiVersion: USER_APPLICATIONS_API_VERSION,
    requireUser: true,
  })

  const formData = new FormData()
  formData.append('isAutoUpdating', isAutoUpdating.toString())
  formData.append('version', version)
  if (manifest) {
    formData.append('manifest', JSON.stringify(manifest))
  }

  if (tarball) {
    formData.append('tarball', tarball, {contentType: 'application/gzip', filename: 'app.tar.gz'})
  }

  let url
  let query

  if (isApp) {
    url = `/user-applications/${applicationId}/deployments`
    query = {appType: 'coreApp'}
  } else {
    url = `/projects/${projectId}/user-applications/${applicationId}/deployments`
    query = {appType: 'studio'}
  }

  return client.request({
    body: formData.pipe(new PassThrough()),
    headers: formData.getHeaders(),
    method: 'POST',
    query,
    url,
  })
}
