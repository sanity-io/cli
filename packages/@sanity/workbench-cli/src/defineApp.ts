import {z} from 'zod/mini'

import {APP_SLUG_PATTERN} from './appSlug.js'
import {
  DockSchema,
  InterfaceDeclarationSchema,
  WebWorkerDeclarationSchema,
  type WorkbenchConfigValue,
} from './contract.js'

/**
 * Dashboard visibility values. Mirrors `APP_VISIBILITIES` in `@sanity/cli-core`
 * (which can't be imported here — pulling the barrel into this lean module bloats
 * the config-load path). Kept in sync by a type test in `defineApp.test.ts`.
 */
const APP_VISIBILITIES = ['default', 'unlisted', 'disabled'] as const

/**
 * Internal application discriminator. Sanity-owned singleton apps only;
 * validated by the schema but excluded from the public `DefineAppInput` type.
 */
const ApplicationType = z.enum(['coreApp', 'studio', 'canvas', 'dashboard'])

/**
 * Runtime-validation schema for `defineApplication`.
 * @internal
 */
export const DefineAppInputSchema = z
  .object({
    /**
     * Internal — Sanity-owned singleton apps only. Validated here but excluded
     * from the public `DefineAppInput` type.
     * @internal
     */
    applicationType: z.optional(ApplicationType),
    /** Default placement inherited by panel and window views. */
    dock: z.optional(DockSchema),
    /**
     * App entrypoint module. Defaults to `./src/App.tsx` when omitted. The build
     * derives the app's navigable `app` view from it. SDK apps only — setting it
     * on a studio is rejected (studio app views are not yet implemented).
     */
    entry: z.optional(z.string("must be a path to the app's entry file")),
    /**
     * Path to the app's icon, relative to the project root: a PNG, JPEG, GIF,
     * WebP, SVG, BMP, TIFF, HEIF or AVIF image of at most 5 MB. Wins over
     * manifest/studio icon.
     */
    icon: z.optional(z.string()),
    /** Sanity-owned app deployed once and installed per org. @internal */
    isSingleton: z.optional(z.boolean()),
    /**
     * Stable identity, distinct from the `slug` address. Defaults to `slug` when
     * omitted. Identity keys — the build id and derived interface ids — are built
     * from this, so renaming the slug no longer changes identity.
     */
    name: z.optional(
      z
        .string()
        .check(
          z.regex(
            APP_SLUG_PATTERN,
            'App `name` must be lowercase alphanumerics and hyphens, starting with a letter and ending with an alphanumeric',
          ),
        ),
    ),
    /** Organization that owns the app — it runs in and deploys to this organization's Dashboard. */
    organizationId: z.string(
      "App `organizationId` is required — pass the owning organization's ID to `defineApplication`",
    ),
    slug: z
      .string('App `slug` is required — the hostname the application is created at on deploy')
      .check(
        z.regex(
          APP_SLUG_PATTERN,
          'App `slug` must be lowercase alphanumerics and hyphens, starting with a letter and ending with an alphanumeric',
        ),
      ),
    /**
     * User-facing app title. Wins over studio.config.ts title on merge. Defaults
     * to `name` in start case (`drop-desk` becomes `Drop Desk`), the way Studio
     * titles a workspace without one.
     */
    title: z.optional(z.string()),
    /** Views the app exposes (e.g. a window, dock panels, and tiles). */
    views: z.optional(z.array(InterfaceDeclarationSchema, 'must be an array of views')),
    /** Dashboard visibility of the app. Defaults to `default` when omitted. */
    visibility: z.optional(z.enum(APP_VISIBILITIES)),
    /** Background web workers the app runs. */
    webWorkers: z.optional(z.array(WebWorkerDeclarationSchema, 'must be an array of web workers')),
  })
  .check(
    z.refine((input) => {
      const names = [
        ...(input.entry === undefined ? [] : [input.name ?? input.slug]),
        ...(input.views ?? []).map((view) => view.name),
        ...(input.webWorkers ?? []).map((webWorker) => webWorker.name),
      ]
      return new Set(names).size === names.length
    }, '`name` must be unique across views and web workers. Rename one of the duplicates.'),
    // Studio app views are not implemented yet. A studio that declares `entry`
    // (the SDK app-view entrypoint) is rejected here rather than silently
    // generating one; studios keep navigating via their existing render path.
    z.refine((input) => !(input.applicationType === 'studio' && input.entry !== undefined), {
      error: 'App views for studios are not implemented yet',
      path: ['entry'],
    }),
  )

/**
 * User-facing input for `defineApplication`. Excludes the internal
 * `applicationType` and `isSingleton`.
 * @public
 */
export type DefineAppInput = Omit<
  z.output<typeof DefineAppInputSchema>,
  'applicationType' | 'isSingleton'
>

/**
 * The app's display title. Without one, `name` (or `slug`) in start case, as
 * Studio's `startCase(name)` does: `my-app-v2` becomes `My App V 2`.
 * @internal
 */
export function resolveAppTitle(app: Pick<DefineAppInput, 'name' | 'slug' | 'title'>): string {
  return (
    app.title?.trim() ||
    ((app.name ?? app.slug).match(/[a-z]+|\d+/gi) ?? [])
      .map((word) => word[0].toUpperCase() + word.slice(1))
      .join(' ')
  )
}

/**
 * Nominal brand the CLI discriminates on to enable the workbench build/deploy
 * codepath. Registered via `Symbol.for` so the marker survives module-realm
 * boundaries — `@sanity/cli-core` re-derives the same global symbol with
 * `Symbol.for` rather than importing it, so it stays internal to this module.
 */
const WORKBENCH_APP: unique symbol = Symbol.for('sanity.workbench.defineApp')

/**
 * The branded result of `defineApplication`. Carries the same fields as the
 * input plus the internal brand — users only ever see `DefineAppInput`.
 * @public
 */
export type DefineAppResult = {
  [K in keyof DefineAppInput]: Exclude<DefineAppInput[K], undefined>
} & {readonly [WORKBENCH_APP]: true}

/**
 * A branded app as the CLI reads it — the full schema shape, including the
 * internal fields `DefineAppInput` omits. Schema-derived so the narrowing
 * can't drift from what the schema validates.
 * @public
 */
export type WorkbenchApp = DefineAppResult & z.output<typeof DefineAppInputSchema>

/**
 * Whether `app` is a branded `defineApplication(...)` result — the sole
 * workbench opt-in.
 * @public
 */
export function isWorkbenchApp(app: unknown): app is WorkbenchApp {
  return typeof app === 'object' && app !== null && WORKBENCH_APP in app
}

/**
 * Declare a Sanity Dashboard application. Identity at runtime — returns the same
 * object reference, tagged with the Dashboard brand. Field validation (the
 * `slug` pattern etc.) runs at build time in the CLI via `DefineAppInputSchema`;
 * this helper stays a thin, pure identity wrapper.
 * @public
 */
export function defineApplication(input: DefineAppInput): DefineAppResult {
  return Object.defineProperty(input, WORKBENCH_APP, {
    configurable: false,
    enumerable: false,
    value: true,
    writable: false,
  }) as DefineAppResult
}

/**
 * One custom field a media library exposes. `src` default-exports a `defineField(...)` schema type.
 * @public
 */
export type MediaLibraryField = MediaLibraryConfig['fields'][number]

/**
 * Sanity-owned singleton, so authors don't name or title the app — only `organizationId` is required.
 * @public
 */
export interface DefineMediaLibraryInput {
  /** Organization that owns the media library — the CLI runs and deploys against it. */
  organizationId: string

  fields?: MediaLibraryField[]
}

/**
 * Nominal brand the CLI discriminates a config on. A config is *not* an app: it
 * carries no `slug`/`title`/application identity, only a target `appType`, its
 * owning `organizationId`, and its `fields`. Registered via `Symbol.for` so the
 * marker survives module-realm boundaries — `@sanity/cli-core` re-derives the
 * same global symbol rather than importing it.
 */
const WORKBENCH_CONFIG: unique symbol = Symbol.for('sanity.workbench.defineConfig')

/**
 * A branded workbench config as the CLI reads it: bound to its target app by
 * `appType`, not carrying its own app identity. The deploy/undeploy/build paths
 * discriminate it via {@link isWorkbenchConfig}.
 * @public
 */
export type WorkbenchConfig = WorkbenchConfigValue & {
  organizationId: string
  readonly [WORKBENCH_CONFIG]: true
}

/** @public */
export type MediaLibraryConfig = Extract<WorkbenchConfig, {appType: 'media-library'}>

/** @public */
export type DashboardConfig = Extract<WorkbenchConfig, {appType: 'dashboard'}>

/** @public */
export type DefineDashboardInput = Omit<DashboardConfig, 'appType' | typeof WORKBENCH_CONFIG>

/**
 * Whether `app` is a branded `unstable_defineMediaLibrary(...)` or `defineDashboard(...)` config — a
 * config-carrier rather than an app. Configs live in `cliConfig.app` alongside
 * apps but resolve through `resolveWorkbenchConfig`, not `resolveWorkbenchApp`.
 * @public
 */
export function isWorkbenchConfig(app: unknown): app is WorkbenchConfig {
  return typeof app === 'object' && app !== null && WORKBENCH_CONFIG in app
}

/**
 * Declare the Sanity Media Library config. The Media Library is a Sanity-owned
 * singleton, so this is not an app — it carries no slug or title, only the
 * target `appType`, its owning organization, and the `fields` it contributes to
 * the installation's config.
 * @public
 */
export function unstable_defineMediaLibrary(input: DefineMediaLibraryInput): MediaLibraryConfig {
  return Object.defineProperty(
    {appType: 'media-library', fields: input.fields ?? [], organizationId: input.organizationId},
    WORKBENCH_CONFIG,
    {configurable: false, enumerable: false, value: true, writable: false},
  ) as MediaLibraryConfig
}

export function defineDashboard(input: DefineDashboardInput): DashboardConfig {
  return Object.defineProperty(
    {
      appType: 'dashboard',
      organizationId: input.organizationId,
      src: input.src,
    },
    WORKBENCH_CONFIG,
    {configurable: false, enumerable: false, value: true, writable: false},
  ) as DashboardConfig
}
