import {basename, dirname} from 'node:path'

import {type AppVisibility, type CliConfig} from '@sanity/cli-core'
import {getErrorMessage} from '@sanity/cli-core/errors'
import {type ImageFile} from '@sanity/cli-core/images'
import {nodeReadableFromWeb} from '@sanity/cli-core/request'
import {spinner} from '@sanity/cli-core/ux'
import {c as createTar} from 'tar'

import {type DerivedInterface, deriveInterfaces} from '../../deriveInterfaces.js'
import {readAppIcon} from '../../readAppIcon.js'
import {
  type Application,
  type BrettAccess,
  type BrettInterface,
  type BrettWorkspace,
  createApplication,
  createDeployment,
  deleteApplication,
  removeApplicationIcon,
  setApplicationIcon,
  setInterfaceIcon,
  updateApplication,
} from '../../services/applications.js'

/**
 * `rollback` undoes the creation, so a later failure leaves no record stranded at the slug.
 * @internal
 */
export interface CreatedApplication {
  application: Application
  rollback: () => Promise<void>
}

function toBrettInterface(iface: DerivedInterface): BrettInterface {
  const {id: _id, src: _src, ...declaration} = iface
  if ('type' in declaration) return declaration

  switch (declaration.surface) {
    case 'asset_source': {
      const {surface, ...view} = declaration
      return {...view, type: surface}
    }
    case 'panel': {
      const {icon: _icon, surface, ...view} = declaration
      return {...view, type: surface}
    }
    case 'tile': {
      const {surface, ...view} = declaration
      return {...view, type: surface}
    }
    case 'window': {
      const {icon: _icon, surface, ...view} = declaration
      return {...view, type: 'app'}
    }
  }
}

/**
 * Create a coreApp record (no deployment), so the CLI can build with its id
 * before shipping the first deployment. First deploy only.
 * @internal
 */
export async function createCoreApp(options: {
  isSingleton?: boolean
  name?: string
  organizationId: string
  slug: string
  title: string
  visibility?: AppVisibility
}): Promise<CreatedApplication> {
  const spin = spinner('Creating application...').start()
  try {
    const application = await createApplication({...options, type: 'coreApp'})
    spin.succeed()
    return {application, rollback: () => deleteApplication(application.id)}
  } catch (error) {
    spin.fail()
    throw error
  }
}

/**
 * Create a studio record (no deployment).
 * @internal
 */
export async function createStudio(options: {
  externalUrl?: string
  name?: string
  organizationId: string
  projectId: string | undefined
  slug: string
  title: string
  visibility?: AppVisibility
}): Promise<CreatedApplication> {
  const spin = spinner('Creating studio...').start()
  try {
    const application = await createApplication({...options, type: 'studio'})
    spin.succeed()
    return {application, rollback: () => deleteApplication(application.id)}
  } catch (error) {
    spin.fail()
    throw error
  }
}

/**
 * Ship a deployment to an already-created (or `deployment.appId`) application,
 * then sync its mutable metadata (`title`, and `slug`/`visibility` when set)
 * and its icon from config. The deploy endpoint ignores these, so a redeploy
 * patches them here alongside the new deployment. No `icon` removes the
 * application's icon. Each interface's `icon` goes on the interface Brett created for it.
 *
 * `onDeployed` fires the instant the deployment is live, before the metadata
 * sync — so a caller can disarm a create-time rollback that must not delete an
 * application once it has an active deployment.
 *
 * `isExternal` skips the tarball: the customer serves the build from the
 * application's registered origin. `moveToSanityHosting` sends `slug` with the
 * tarball, so an externally hosted application moves to Sanity hosting at it.
 * @internal
 */
export async function deployWorkbenchApp(options: {
  access?: readonly BrettAccess[]
  app: CliConfig['app']
  applicationId: string
  icon?: ImageFile
  isApp: boolean
  isAutoUpdating: boolean
  isExternal?: boolean
  label?: string
  mfManifest: Record<string, unknown>
  moveToSanityHosting?: boolean
  onDeployed?: () => void
  /**
   * The address from config. Only `createApplication` used to send it, so an
   * app with a `deployment.appId` kept whatever slug it was created at.
   */
  slug?: string
  sourceDir: string
  title: string
  version: string
  visibility?: AppVisibility
  workDir: string
  workspaces?: readonly BrettWorkspace[]
}): Promise<void> {
  const {
    access,
    app,
    applicationId,
    icon,
    isApp,
    isAutoUpdating,
    isExternal = false,
    label = 'Deploying...',
    mfManifest,
    moveToSanityHosting = false,
    onDeployed,
    slug,
    sourceDir,
    title,
    version,
    visibility,
    workDir,
    workspaces,
  } = options
  const tarball = isExternal
    ? undefined
    : nodeReadableFromWeb(createTar({cwd: dirname(sourceDir), gzip: true}, [basename(sourceDir)]))

  // Read before deploying, so a bad icon path fails while nothing is live.
  const interfaces = await Promise.all(
    deriveInterfaces(app, {appTitle: title, isApp}).map(async (iface) => ({
      brett: toBrettInterface(iface),
      icon: 'icon' in iface && iface.icon ? await readAppIcon(workDir, iface.icon) : undefined,
    })),
  )

  const spin = spinner(label).start()
  try {
    const deployment = await createDeployment({
      access,
      applicationId,
      // Brett assigns the id and resolves modules by `moduleId`, so neither travels.
      interfaces: interfaces.map(({brett}) => brett),
      isAutoUpdating,
      mfManifest,
      slug: moveToSanityHosting ? slug : undefined,
      tarball,
      version,
      workspaces,
    })
    onDeployed?.()
    try {
      await updateApplication(applicationId, {
        title,
        ...(slug ? {slug} : {}),
        ...(visibility ? {visibility} : {}),
      })
    } catch (error) {
      throw toSlugRejection(error, slug)
    }
    if (icon) {
      try {
        await setApplicationIcon(applicationId, icon)
      } catch (error) {
        throw toIconRejection(
          error,
          'The app icon was rejected',
          "The deployment is live with the application's previous icon. Change `app.icon`",
        )
      }
    } else {
      await removeApplicationIcon(applicationId)
    }
    for (const {
      brett: {name, type},
      icon: interfaceIcon,
    } of interfaces) {
      if (!interfaceIcon) continue

      const iface = deployment.interfaces.find((i) => i.type === type && i.name === name)
      if (!iface) {
        throw new Error(
          `The deployment is live, but has no ${type} interface named "${name}" to set its icon on.`,
        )
      }
      try {
        await setInterfaceIcon(applicationId, iface.id, interfaceIcon)
      } catch (error) {
        throw toIconRejection(
          error,
          `The icon of view "${name}" was rejected`,
          "The deployment is live without it. Change the view's `icon`",
        )
      }
    }
    spin.succeed()
  } catch (error) {
    spin.clear()
    throw error
  }
}

/**
 * The slug is the one synced field the server validates — it must be free
 * within the organization, and a singleton app only accepts its reserved
 * identifiers — so a 4xx on the metadata patch is a rejected rename. Name the
 * slug and the server's reason; anything else propagates untouched.
 */
function toSlugRejection(error: unknown, slug: string | undefined): unknown {
  const statusCode = (error as {statusCode?: number})?.statusCode
  if (!slug || statusCode === undefined || statusCode < 400 || statusCode >= 500) return error
  return new Error(
    `Slug "${slug}" was rejected: ${getErrorMessage(error)}. The deployment is live at the application's previous slug — change \`app.slug\` in sanity.cli.ts and deploy again.`,
    {cause: error},
  )
}

/** A 4xx on an icon upload is the image being rejected; name the server's reason. */
function toIconRejection(error: unknown, rejected: string, fix: string): unknown {
  const statusCode = (error as {statusCode?: number})?.statusCode
  if (statusCode === undefined || statusCode < 400 || statusCode >= 500) return error
  return new Error(
    `${rejected}: ${getErrorMessage(error)}. ${fix} in sanity.cli.ts and deploy again.`,
    {cause: error},
  )
}
