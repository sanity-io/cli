import {PassThrough, type Readable} from 'node:stream'

import {type AppVisibility, getGlobalCliClient} from '@sanity/cli-core'
import {type ImageFile} from '@sanity/cli-core/images'
import {isStaging} from '@sanity/cli-core/util'
import {type ApplicationBase} from '@sanity/sdk'
import FormData from 'form-data'

import {type TileInterfaceMetadata, type ViewPlacementMetadata} from '../contract.js'
import {APP_WORKBENCH_API_VERSION} from './apiVersion.js'

export type ApplicationType = 'coreApp' | 'studio'

export type Application = ApplicationBase

interface BrettInterfaceBase {
  moduleId: string
  name: string
  title: string
  version: string
}

/**
 * An interface as Brett stores it, discriminated on `type`. `moduleId` is
 * remote-relative — the host prepends the app's id. Brett assigns the id.
 * @internal
 */
export type BrettInterface =
  | (BrettInterfaceBase & {metadata: null; type: 'asset_source'})
  | (BrettInterfaceBase & {metadata: null; type: 'worker'})
  | (BrettInterfaceBase & {metadata: TileInterfaceMetadata; type: 'tile'})
  | (BrettInterfaceBase & {metadata: ViewPlacementMetadata | null; type: 'app'})
  | (BrettInterfaceBase & {metadata: ViewPlacementMetadata | null; type: 'panel'})

/**
 * A resource a deployment may interact with, as Brett stores it. Per-deployment
 * and forbidden for singletons (the server 400s).
 */
export interface BrettAccess {
  resourceId: string
  resourceType: 'canvas' | 'dashboard' | 'dataset' | 'media-library'
}

/** A studio workspace as Brett stores it. */
export interface BrettWorkspace {
  dataset: string
  projectId: string
  /** Lexicon schema descriptor id; Brett requires one per workspace. */
  schemaDescriptorId: string

  basePath?: string
  icon?: string
  name?: string
  subtitle?: string
  title?: string
}

/**
 * The organization's Dashboard, on its host slug when it has one. Sessions are
 * per origin and the org ID host redirects to the slug host, so a link to the
 * org ID host would make the user sign in again.
 */
export function getWorkbenchUrl(organizationId: string, hostSlug?: string | null): string {
  const host = (hostSlug ?? organizationId).toLowerCase()
  return `https://${host}.${isStaging() ? 'run.sanity.work' : 'sanity.run'}`
}

/** Where a deployed application is served on its organization's workbench. */
export function getApplicationUrl(
  application: Pick<Application, 'id' | 'organizationId' | 'slug' | 'type'>,
  hostSlug?: string | null,
): string {
  const segment = application.type === 'studio' ? 'studios' : 'applications'
  return `${getWorkbenchUrl(application.organizationId, hostSlug)}/${segment}/${application.slug ?? application.id}`
}

async function getClient() {
  return getGlobalCliClient({apiVersion: APP_WORKBENCH_API_VERSION, requireUser: true})
}

/** `config` is present only when `include` requests it. */
export async function getApplication(
  applicationId: string,
  include?: 'config.mfManifest',
): Promise<(Application & {config?: {mfManifest?: Record<string, unknown>}}) | null> {
  const client = await getClient()
  try {
    return await client.request({
      ...(include ? {query: {include}} : {}),
      url: `/applications/${applicationId}`,
    })
  } catch (err) {
    if ((err as {statusCode?: number})?.statusCode === 404) return null
    throw err
  }
}

export async function getOrganizationApplication(
  organizationId: string,
  idOrSlug: string,
  signal?: AbortSignal,
): Promise<
  (Application & {activeDeployment: {createdAt: string; deployedBy: string} | null}) | null
> {
  const client = await getGlobalCliClient({
    apiVersion: APP_WORKBENCH_API_VERSION,
    ignoreWarnings: ['This is an experimental API version', 'which will change without warning'],
    requireUser: true,
  })
  try {
    return await client.request({
      query: {include: 'activeDeployment'},
      signal,
      url: `/organizations/${organizationId}/applications/${idOrSlug}`,
    })
  } catch (err) {
    if ((err as {statusCode?: number})?.statusCode === 404) return null
    throw err
  }
}

/** Every application in an organization, in one page (`limit=none`). */
export async function listApplications(organizationId: string): Promise<Application[]> {
  const client = await getClient()
  const {data}: {data: Application[]} = await client.request({
    query: {limit: 'none', organizationId},
    url: '/applications',
  })
  return data
}

/**
 * Create an application record (no deployment), so the CLI can build with the
 * returned id, then ship it via {@link createDeployment}.
 */
export async function createApplication(options: {
  /** The origin a customer serves the build from; Brett then never hosts a bundle for it. */
  externalUrl?: string
  isSingleton?: boolean
  name?: string
  organizationId: string
  projectId?: string
  slug: string
  title: string
  type: ApplicationType
  visibility?: AppVisibility
}): Promise<Application> {
  const {externalUrl, isSingleton, name, organizationId, projectId, slug, title, type, visibility} =
    options
  const client = await getClient()
  return client.request({
    body: {
      organizationId,
      slug,
      title,
      type,
      // Identity, distinct from the slug address. Omitted → Brett defaults it to slug.
      ...(name ? {name} : {}),
      // Brett requires `isSingleton` on `POST /applications`, so the request
      // builder keeps forwarding it even though the CLI itself never sets it.
      ...(isSingleton === undefined ? {} : {isSingleton}),
      ...(visibility ? {visibility} : {}),
      ...(externalUrl ? {externalUrl} : {}),
      // Studio config is set once, at create — it's immutable on redeploy.
      ...(projectId ? {config: {studio: {projectId}}} : {}),
    },
    method: 'POST',
    url: `/applications`,
  })
}

/** Mutable application fields the deploy flow patches after create. */
export interface ApplicationUpdate {
  /** The address the application is served at; renaming moves it. */
  slug?: string
  title?: string
  visibility?: AppVisibility
}

// Patch an application's mutable fields.
export async function updateApplication(
  applicationId: string,
  update: ApplicationUpdate,
): Promise<void> {
  const client = await getClient()
  await client.request({body: update, method: 'PATCH', url: `/applications/${applicationId}`})
}

/** Upload the application's icon, replacing any it has. */
export async function setApplicationIcon(applicationId: string, icon: ImageFile): Promise<void> {
  const client = await getClient()
  await client.request({
    body: icon.image,
    headers: {'Content-Type': icon.contentType},
    method: 'PUT',
    url: `/applications/${applicationId}/icon`,
  })
}

/** Remove the application's icon; removing one that isn't set changes nothing. */
export async function removeApplicationIcon(applicationId: string): Promise<void> {
  const client = await getClient()
  await client.request({method: 'DELETE', url: `/applications/${applicationId}/icon`})
}

/** Upload an app or panel interface's icon, replacing any it has. */
export async function setInterfaceIcon(
  applicationId: string,
  interfaceId: string,
  icon: ImageFile,
): Promise<void> {
  const client = await getClient()
  await client.request({
    body: icon.image,
    headers: {'Content-Type': icon.contentType},
    method: 'PUT',
    url: `/applications/${applicationId}/interfaces/${interfaceId}/icon`,
  })
}

/**
 * Deploy a new active version to an existing application. `mfManifest` is the
 * build's federation manifest; `tarball` is omitted for an external application,
 * whose build the customer serves themselves.
 */
export async function createDeployment(options: {
  access?: readonly BrettAccess[]
  applicationId: string
  interfaces: readonly BrettInterface[]
  isAutoUpdating: boolean
  mfManifest: Record<string, unknown>
  tarball?: Readable
  version: string
  workspaces?: readonly BrettWorkspace[]
}): Promise<{id: string; interfaces: {id: string; name: string; type: BrettInterface['type']}[]}> {
  const {
    access,
    applicationId,
    interfaces,
    isAutoUpdating,
    mfManifest,
    tarball,
    version,
    workspaces,
  } = options
  const formData = new FormData()
  formData.append('isAutoUpdating', isAutoUpdating.toString())
  appendDeploymentParts(formData, {access, interfaces, mfManifest, tarball, version, workspaces})
  return request(`/applications/${applicationId}/deployments`, formData)
}

/** Soft-deletes the application and all its deployments; already deleted counts as done. */
export async function deleteApplication(applicationId: string): Promise<void> {
  const client = await getClient()
  try {
    await client.request({method: 'DELETE', url: `/applications/${applicationId}`})
  } catch (err) {
    if ((err as {statusCode?: number})?.statusCode !== 404) throw err
  }
}

function appendDeploymentParts(
  formData: FormData,
  {
    access,
    interfaces,
    mfManifest,
    tarball,
    version,
    workspaces,
  }: {
    access?: readonly BrettAccess[]
    interfaces: readonly BrettInterface[]
    mfManifest: Record<string, unknown>
    tarball?: Readable
    version: string
    workspaces?: readonly BrettWorkspace[]
  },
): void {
  formData.append('version', version)
  appendJson(formData, 'interfaces', interfaces)
  // Studio-only — the server rejects a workspaces part on non-studio types.
  if (workspaces?.length) appendJson(formData, 'workspaces', workspaces)
  // Per-deployment; forbidden for singletons, so callers omit it there.
  if (access?.length) appendJson(formData, 'access', access)
  appendJson(formData, 'mfManifest', mfManifest)
  // Last: the server requires every field part to precede the tarball.
  if (tarball) {
    formData.append('tarball', tarball, {contentType: 'application/gzip', filename: 'app.tar.gz'})
  }
}

/** Structured parts must arrive as JSON so the server parses them. */
function appendJson(formData: FormData, name: string, value: unknown): void {
  formData.append(name, JSON.stringify(value), {contentType: 'application/json'})
}

async function request<T>(url: string, formData: FormData): Promise<T> {
  const client = await getClient()
  return client.request({
    body: formData.pipe(new PassThrough()),
    headers: formData.getHeaders(),
    method: 'POST',
    url,
  })
}
