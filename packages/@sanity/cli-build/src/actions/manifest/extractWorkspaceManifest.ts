import {doImport, resolveLocalPackageFrom, resolveLocalPackagePath} from '@sanity/cli-core'
import {type ManifestSchemaType} from '@sanity/schema/_internal'
import {type Schema} from '@sanity/types'
import {type Workspace} from 'sanity'

import {type resolveIcon as resolveIconFn} from './iconResolver.js'
import {type SchemaIconProps} from './resolveSchemaIcon.js'
import {type CreateWorkspaceManifest, type ManifestTool} from './types.js'

const iconResolverPath = new URL('iconResolver.js', import.meta.url).href

async function lazyResolveIcon(): Promise<typeof resolveIconFn> {
  const mod = await doImport(iconResolverPath)
  return mod.resolveIcon
}

/**
 * Extracts manifest data from an array of workspaces
 */
export async function extractWorkspaceManifest(
  workspaces: Workspace[],
  workDir: string,
): Promise<CreateWorkspaceManifest[]> {
  const resolveIcon = await lazyResolveIcon()
  return Promise.all(
    workspaces.map(async (workspace) => {
      const [icon, serializedSchema, serializedTools] = await Promise.all([
        resolveIcon({
          icon: workspace.icon,
          subtitle: workspace.subtitle,
          title: workspace.title,
          workDir,
        }),
        extractManifestSchemaTypes(workspace.schema as Schema, workDir),
        extractManifestTools(workspace.tools, workDir, resolveIcon),
      ])

      return {
        basePath: workspace.basePath,
        dataset: workspace.dataset,
        icon,
        mediaLibrary: workspace.mediaLibrary,
        name: workspace.name,
        projectId: workspace.projectId,
        schema: serializedSchema,
        subtitle: workspace.subtitle,
        title: workspace.title,
        tools: serializedTools,
      }
    }),
  )
}

/**
 * Extracts all serializable properties from userland schema types,
 * so they best-effort can be used as definitions for Schema.compile.
 *
 * Uses the `@sanity/schema` that the studio's `sanity` compiled the schema with, not the CLI's own
 * copy. Inferred previews and built-in validators are tracked in module state, so another copy
 * would write them to the manifest as if the user had declared them.
 *
 * @internal
 */
export async function extractManifestSchemaTypes(
  schema: Schema,
  workDir: string,
): Promise<ManifestSchemaType[]> {
  const studioSchema = await resolveLocalPackageFrom<typeof import('@sanity/schema/_internal')>(
    '@sanity/schema/_internal',
    resolveLocalPackagePath('sanity', workDir),
  )

  return studioSchema.extractManifestSchemaTypes(schema)
}

/**
 * Extracts tool information from workspace tools
 */
const extractManifestTools = async (
  tools: Workspace['tools'],
  workDir: string,
  resolveIcon: typeof resolveIconFn,
): Promise<ManifestTool[]> => {
  return Promise.all(
    tools.map(async (tool) => {
      const {
        __internalApplicationType: type,
        icon,
        name,
        title,
      } = tool as Workspace['tools'][number] & {__internalApplicationType: string}
      return {
        icon: await resolveIcon({
          icon: icon as SchemaIconProps['icon'],
          title,
          workDir,
        }),
        name,
        title,
        type: type || null,
      } satisfies ManifestTool
    }),
  )
}
