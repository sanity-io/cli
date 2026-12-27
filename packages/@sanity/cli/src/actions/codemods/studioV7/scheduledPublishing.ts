import {readFile} from 'node:fs/promises'

import {getProjectCliClient, getStudioConfig, type Output, subdebug} from '@sanity/cli-core'
import {confirm} from '@sanity/cli-core/ux'

import {type LoadedPlugin} from '../../../../codemods/studioV7/configMigrations/types.js'
import {withBlueprintResourceBindings} from '../../../util/withBlueprintResourceBindings.js'
import {pinnedVersions} from './packages.js'
import {mismatchedStudioPackages} from './studioCopies.js'

const debug = subdebug('codemod:studio-v7:scheduled-publishing')

export const SCHEDULED_PUBLISHING_PACKAGE = '@sanity/scheduled-publishing'
export const SCHEDULED_PUBLISHING_OPTION = 'scheduled-publishing'

/** The message the user asked for, word for word, when the schedules can't be looked up. */
export const CHECK_FAILED_MESSAGE =
  'Failed to check for existence of scheduled content. Have you ran `sanity login`?'

/** The API version and probe Studio v6 uses to tell whether a dataset has used scheduling. */
const API_VERSION = '2025-02-19'
const PROBE_TIMEOUT = 10_000

/**
 * Why a workspace does or doesn't get the plugin. In v6 the built-in plugin loaded unless the
 * workspace turned it off, had no plugins, or had the 2.x plugin, and it showed only when the
 * workspace turned it on explicitly or its dataset had scheduled something.
 */
type ScheduledPublishingReason =
  | 'answer'
  | 'check-failed'
  | 'explicit'
  | 'has-plugin'
  | 'no-plugins'
  | 'no-scheduled-content'
  | 'scheduled-content'
  | 'switched-off'
  | 'user-no'
  | 'user-yes'

const REASON_TEXT: Record<ScheduledPublishingReason, string> = {
  answer: `from --option ${SCHEDULED_PUBLISHING_OPTION}`,
  'check-failed': "couldn't check for scheduled content",
  explicit: 'already explicitly switched on',
  'has-plugin': `already has ${SCHEDULED_PUBLISHING_PACKAGE}`,
  'no-plugins': 'switched off: no plugins, so v6 never loaded it',
  'no-scheduled-content': 'no scheduled content',
  'scheduled-content': 'scheduled content exists',
  'switched-off': 'switched off with `enabled: false`',
  'user-no': 'user answered no',
  'user-yes': 'user answered yes',
}

interface WorkspaceScheduledPublishing {
  dataset: string
  index: number
  /** `null` while undecided: the check failed and nobody answered yet. */
  install: boolean | null
  name: string
  projectId: string
  reason: ScheduledPublishingReason
}

/** What `prepare` found, for the table and for `--json`. */
interface ScheduledPublishingResult {
  /** A question for each undecided workspace, for a supervising process to put to the user. */
  questions: {question: string; workspace: string}[]
  /** The `--option` that applies these decisions, with the user's answers added. */
  suggestedOption: string
  workspaces: WorkspaceScheduledPublishing[]

  /** Why the schedules couldn't be looked up, if they couldn't. */
  checkError?: string
  /** Installed packages that may keep the studio config from loading, if it didn't. */
  configCause?: string
  /** Why the studio config couldn't be loaded, if it couldn't. */
  configError?: string
}

export interface ScheduledPublishingDecision {
  /** For the transform: `studioWorkspaces`, or `scheduledPublishing` when the config didn't load. */
  options: Record<string, string>
  result: ScheduledPublishingResult

  /** Set when a run that can't ask still has undecided workspaces. */
  stop?: string
}

interface RawWorkspace {
  dataset: string
  projectId: string

  /** A workspace on another Sanity environment, such as staging, sets its API host. */
  apiHost?: string
  name?: string
  plugins?: unknown[]
  scheduledPublishing?: unknown
}

type Answer = {kind: 'all'} | {kind: 'names'; names: string[]} | {kind: 'none'}

/** `all`, `none` or names, from `--option`. `yes` and `no` are kept as synonyms. */
function parseAnswer(value: string): Answer {
  const text = value.trim()
  if (text === 'all' || text === 'yes') return {kind: 'all'}
  if (text === 'none' || text === 'no') return {kind: 'none'}
  const names = text
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean)
  return names.length > 0 ? {kind: 'names', names} : {kind: 'none'}
}

/** An answer in the one form the transform and `finalize` read. */
function canonical(answer: Answer): string {
  return answer.kind === 'names' ? answer.names.join(',') : answer.kind
}

/** Whether the run needs the plugin installed, from the options `prepare` returned. */
export async function needsPlugin(options: Record<string, string>): Promise<boolean> {
  const loaded =
    options.studioWorkspaces ??
    (options.studioWorkspacesPath
      ? await readFile(options.studioWorkspacesPath, 'utf8').catch(() => '')
      : '')
  if (loaded) {
    return (JSON.parse(loaded) as {scheduledPublishing: {install: boolean}}[]).some(
      (workspace) => workspace.scheduledPublishing.install,
    )
  }
  return parseAnswer(options.scheduledPublishing ?? 'none').kind !== 'none'
}

function hasPlugin(plugins: unknown[] | undefined): boolean {
  return (plugins ?? []).some((plugin) => {
    if (!plugin || typeof plugin !== 'object') return false
    if ('name' in plugin && plugin.name === SCHEDULED_PUBLISHING_PACKAGE) return true
    return 'plugins' in plugin && Array.isArray(plugin.plugins) && hasPlugin(plugin.plugins)
  })
}

/** The decision the config alone settles, without looking anything up. */
function fromConfig(
  workspace: RawWorkspace,
): {install: boolean; reason: ScheduledPublishingReason} | undefined {
  const option = workspace.scheduledPublishing
  const enabled =
    option && typeof option === 'object' && 'enabled' in option ? option.enabled : undefined
  if (hasPlugin(workspace.plugins)) return {install: false, reason: 'has-plugin'}
  if (enabled === false) return {install: false, reason: 'switched-off'}
  if (enabled === true) return {install: true, reason: 'explicit'}
  if (!workspace.plugins?.length) return {install: false, reason: 'no-plugins'}
  return undefined
}

/** Whether the dataset has ever scheduled anything, the way v6 Studio checks it. */
async function hasScheduledContent({apiHost, dataset, projectId}: RawWorkspace): Promise<boolean> {
  const client = await getProjectCliClient({
    apiVersion: API_VERSION,
    dataset,
    projectId,
    requireUser: true,
    useProjectHostname: true,
    ...(apiHost ? {apiHost} : {}),
  })
  const response = await client.request<{schedules?: unknown[]}>({
    signal: AbortSignal.timeout(PROBE_TIMEOUT),
    tag: 'scheduled-publishing-used',
    url: `/schedules/${projectId}/${dataset}?limit=1`,
  })
  return (response.schedules?.length ?? 0) > 0
}

async function loadWorkspaces(workDir: string, blueprints?: boolean): Promise<RawWorkspace[]> {
  const config = await withBlueprintResourceBindings({blueprints, workDir}, () =>
    getStudioConfig(workDir, {resolvePlugins: false}),
  )
  const list = (Array.isArray(config) ? config : [config]) as RawWorkspace[]
  // Studio names a lone unnamed workspace `default`
  return list.map((workspace) =>
    list.length === 1 && !workspace.name ? {...workspace, name: 'default'} : workspace,
  )
}

function renderTable(workspaces: WorkspaceScheduledPublishing[]): string {
  const rows = workspaces.map((workspace) => [
    workspace.name,
    workspace.projectId,
    workspace.dataset,
    workspace.install === null ? '?' : workspace.install ? 'yes' : 'no',
    REASON_TEXT[workspace.reason],
  ])
  const header = ['Workspace', 'Project', 'Dataset', 'Install', 'Why']
  const widths = header.map((title, column) =>
    Math.max(title.length, ...rows.map((row) => row[column]!.length)),
  )
  const line = (cells: string[]) =>
    cells
      .map((cell, column) => cell.padEnd(widths[column]!))
      .join('  ')
      .trimEnd()
  return [line(header), ...rows.map((row) => line(row))].join('\n')
}

/**
 * Decides, per workspace, whether it gets the `@sanity/scheduled-publishing` plugin, which takes
 * over v6's legacy scheduled publishing. In order: an `--option` answer decides every workspace as
 * given; the config settles explicit opt-ins, workspaces that turned it off or have no plugins,
 * and ones with the plugin already; the rest get it when their dataset has scheduled content, as
 * Studio checks. When that check fails, an interactive run asks per workspace. A run that can't
 * ask leaves them undecided: a dry run reports them as questions, and a real run stops.
 */
export async function decideScheduledPublishing({
  answers,
  blueprints,
  dry,
  interactive,
  output,
  workDir,
}: {
  answers: Record<string, string>
  blueprints?: boolean
  dry: boolean
  interactive: boolean
  output: Output
  workDir: string
}): Promise<ScheduledPublishingDecision> {
  const given = answers[SCHEDULED_PUBLISHING_OPTION]
  if (given !== undefined && !given.trim()) {
    throw new Error(
      `--option ${SCHEDULED_PUBLISHING_OPTION} needs a value: all, none, or workspace names.`,
    )
  }
  const answer = given === undefined ? undefined : parseAnswer(given)

  let raw: RawWorkspace[] | undefined
  let configError: string | undefined
  let configCause: string | undefined
  try {
    raw = await loadWorkspaces(workDir, blueprints)
  } catch (error) {
    configError = error instanceof Error ? error.message : String(error)
    debug('Could not load the studio config: %s', configError)
    configCause = (await mismatchedStudioPackages(workDir, pinnedVersions())).join(' ') || undefined
  }

  // Without the config there are no workspaces to decide for: the answer applies as given
  if (!raw) {
    output.warn(`Could not load the studio config to check scheduled publishing: ${configError}`)
    const result: ScheduledPublishingResult = {
      configCause,
      configError,
      questions: answer
        ? []
        : [
            {
              question: `Does this studio use scheduled publishing? Studio v7 needs the ${SCHEDULED_PUBLISHING_PACKAGE} plugin for it.`,
              workspace: '*',
            },
          ],
      suggestedOption: `${SCHEDULED_PUBLISHING_OPTION}=${answer ? canonical(answer) : 'none'}`,
      workspaces: [],
    }
    let chosen = answer
    if (!chosen && interactive) {
      const uses = await confirm({default: false, message: result.questions[0]!.question})
      const picked: Answer = uses ? {kind: 'all'} : {kind: 'none'}
      chosen = picked
      result.questions = []
      result.suggestedOption = `${SCHEDULED_PUBLISHING_OPTION}=${canonical(picked)}`
    }
    return {
      options: {scheduledPublishing: canonical(chosen ?? {kind: 'none'})},
      result,
      ...(chosen || dry
        ? {}
        : {
            stop: `Could not load the studio config, so the codemod can't tell whether it uses scheduled publishing. Rerun with --option ${SCHEDULED_PUBLISHING_OPTION}=all, none, or the names of the workspaces that use it.`,
          }),
    }
  }

  const workspaces: WorkspaceScheduledPublishing[] = raw.map((workspace, index) => ({
    dataset: workspace.dataset,
    index,
    install: null,
    name: workspace.name ?? `#${index + 1}`,
    projectId: workspace.projectId,
    reason: 'check-failed',
  }))

  let checkError: string | undefined
  if (answer) {
    for (const workspace of workspaces) {
      workspace.install =
        answer.kind === 'all' || (answer.kind === 'names' && answer.names.includes(workspace.name))
      workspace.reason = 'answer'
    }
    if (answer.kind === 'names') {
      const unknown = answer.names.filter((name) => !workspaces.some((w) => w.name === name))
      if (unknown.length > 0) {
        output.warn(
          `No workspace is named ${unknown.map((name) => `\`${name}\``).join(', ')}. The workspaces are: ${workspaces.map((w) => `\`${w.name}\``).join(', ')}.`,
        )
      }
    }
  } else {
    // One lookup per API host, project and dataset, as Studio caches it
    const lookups = new Map<string, Promise<boolean>>()
    for (const [index, workspace] of workspaces.entries()) {
      const settled = fromConfig(raw[index]!)
      if (settled) {
        Object.assign(workspace, settled)
        continue
      }
      const key = `${raw[index]!.apiHost ?? ''}\0${workspace.projectId}\0${workspace.dataset}`
      if (!lookups.has(key)) lookups.set(key, hasScheduledContent(raw[index]!))
      try {
        const found = await lookups.get(key)!
        workspace.install = found
        workspace.reason = found ? 'scheduled-content' : 'no-scheduled-content'
      } catch (error) {
        checkError ??= error instanceof Error ? error.message : String(error)
        debug('Could not look up schedules for %s: %s', workspace.name, error)
      }
    }

    if (checkError) {
      output.warn(CHECK_FAILED_MESSAGE)
      debug('First lookup error: %s', checkError)
      if (interactive) {
        for (const workspace of workspaces.filter((w) => w.install === null)) {
          const yes = await confirm({
            default: false,
            message: `Switch legacy scheduled publishing on for the \`${workspace.name}\` workspace (${workspace.projectId}/${workspace.dataset})?`,
          })
          workspace.install = yes
          workspace.reason = yes ? 'user-yes' : 'user-no'
        }
      }
    }
  }

  output.log(`\nScheduled publishing in Studio v7, per workspace:\n${renderTable(workspaces)}\n`)

  const undecided = workspaces.filter((workspace) => workspace.install === null)
  const installed = workspaces.filter((workspace) => workspace.install)
  const suggestedOption = `${SCHEDULED_PUBLISHING_OPTION}=${
    installed.length > 0 ? installed.map((workspace) => workspace.name).join(',') : 'none'
  }`
  const result: ScheduledPublishingResult = {
    ...(checkError ? {checkError} : {}),
    questions: undecided.map((workspace) => ({
      question: `Should the \`${workspace.name}\` workspace (${workspace.projectId}/${workspace.dataset}) keep legacy scheduled publishing, with the ${SCHEDULED_PUBLISHING_PACKAGE} plugin?`,
      workspace: workspace.name,
    })),
    suggestedOption,
    workspaces,
  }

  let stop: string | undefined
  if (undecided.length > 0) {
    const names = undecided.map((workspace) => `\`${workspace.name}\``).join(', ')
    const next = `Rerun with --option ${suggestedOption}, adding the names of the workspaces among ${names} that should keep it.`
    if (dry) output.log(`Undecided: ${names}. This dry run leaves them out. ${next}`)
    else stop = `${CHECK_FAILED_MESSAGE} Undecided: ${names}. ${next}`
  }

  return {
    options: {
      studioWorkspaces: JSON.stringify(
        workspaces.map(({index, install, name}) => {
          const option = raw[index]!.scheduledPublishing
          const format =
            option && typeof option === 'object' && 'inputDateTimeFormat' in option
              ? option.inputDateTimeFormat
              : undefined
          return {
            index,
            name,
            paths: optionPaths(raw[index]!),
            plugins: pluginOptions(raw[index]!.plugins),
            scheduledPublishing: {
              install: install === true,
              ...(typeof format === 'string' ? {format} : {}),
            },
          }
        }),
      ),
    },
    result,
    ...(stop ? {stop} : {}),
  }
}

/**
 * The plugins a loaded workspace uses, nested ones included, with the options each sets. Plugins
 * that set nothing but their name are left out.
 */
export function pluginOptions(plugins: unknown): LoadedPlugin[] {
  if (!Array.isArray(plugins)) return []
  return plugins.flatMap((plugin: unknown): LoadedPlugin[] => {
    if (!plugin || typeof plugin !== 'object') return []
    const {name, plugins: nested} = plugin as {name?: unknown; plugins?: unknown}
    const paths = optionPaths(plugin).filter((path) => path !== 'name')
    return [
      ...(paths.length > 0 ? [{name: typeof name === 'string' ? name : 'unnamed', paths}] : []),
      ...pluginOptions(nested),
    ]
  })
}

/** Options too large or too dynamic to list, and that no migration reads. */
const UNLISTED = new Set(['plugins', 'schema', 'theme', 'tools'])

/**
 * The options a loaded workspace sets, as dotted paths (`beta.comments`), so the transform can say
 * what applies to a workspace it can't find. Keys only: values can hold anything, and the list
 * travels on the transform's command line.
 */
function optionPaths(workspace: object, prefix = '', depth = 0): string[] {
  return Object.entries(workspace).flatMap(([key, value]) => {
    if (depth === 0 && UNLISTED.has(key)) return []
    const path = `${prefix}${key}`
    const nested =
      value && typeof value === 'object' && !Array.isArray(value) && depth < 3
        ? optionPaths(value, `${path}.`, depth + 1)
        : []
    return [path, ...nested]
  })
}
