import {z} from 'zod/mini'

import {APP_VISIBILITIES, type CliConfig, type ReactCompilerConfig} from './types/cliConfig.js'
import {type UserViteConfig} from './types/userViteConfig'

/**
 * @public
 */
export const cliConfigSchema = z.object({
  api: z.optional(
    z.object({
      dataset: z.optional(z.string()),
      projectId: z.optional(z.string()),
    }),
  ),

  app: z.optional(
    z.object({
      entry: z.optional(z.string()),
      icon: z.optional(z.string()),
      id: z.optional(z.string()),
      organizationId: z.optional(z.string()),
      title: z.optional(z.string()),
      visibility: z.optional(z.enum(APP_VISIBILITIES)),
    }),
  ),

  autoUpdates: z.optional(z.boolean()),

  deployment: z.optional(
    z.object({
      appId: z.optional(z.string()),
      autoUpdates: z.optional(z.boolean()),
      studioHost: z.optional(
        z.never({
          error:
            'deployment.studioHost is not supported. Move studioHost to the top level of sanity.cli.ts, or pass --url <hostname> to sanity deploy.',
        }),
      ),
    }),
  ),

  graphql: z.optional(
    z.array(
      z.object({
        filterSuffix: z.optional(z.string()),
        generation: z.optional(z.enum(['gen1', 'gen2', 'gen3'])),
        id: z.optional(z.string()),
        nonNullDocumentFields: z.optional(z.boolean()),
        playground: z.optional(z.boolean()),
        source: z.optional(z.string()),
        tag: z.optional(z.string()),
        workspace: z.optional(z.string()),
      }),
    ),
  ),

  mediaLibrary: z.optional(
    z.object({
      aspectsPath: z.optional(z.string()),
    }),
  ),

  project: z.optional(
    z.object({
      basePath: z.optional(z.string()),
    }),
  ),

  reactCompiler: z.optional(z.custom<boolean | ReactCompilerConfig>()),

  reactStrictMode: z.optional(z.boolean()),

  schemaExtraction: z.optional(
    z.object({
      enabled: z.optional(z.boolean()),
      enforceRequiredFields: z.optional(z.boolean()),
      path: z.optional(z.string()),
      watchPatterns: z.optional(z.array(z.string())),
      workspace: z.optional(z.string()),
    }),
  ),

  secretScan: z.optional(
    z.object({
      allowEnvironmentVariables: z.optional(z.array(z.string())),
      onDetect: z.optional(z.enum(['fail', 'warn'])),
    }),
  ),

  server: z.optional(
    z.object({
      hostname: z.optional(z.string()),
      port: z.optional(z.number()),
    }),
  ),

  studioHost: z.optional(z.string()),

  unstable_bundledDev: z.optional(z.boolean()),

  unstable_documentComponent: z.optional(z.boolean()),

  vite: z.optional(z.custom<UserViteConfig>()),

  typegen: z.optional(z.custom<NonNullable<CliConfig['typegen']>>()),
}) satisfies z.core.$ZodType<CliConfig>
