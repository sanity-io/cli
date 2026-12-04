import {readFile} from 'node:fs/promises'
import path from 'node:path'

import {isInteractive, type Output, tryFindStudioConfigPath} from '@sanity/cli-core'
import {confirm} from '@sanity/cli-core/ux'

export const SCHEDULED_PUBLISHING_PACKAGE = '@sanity/scheduled-publishing'

/**
 * Whether the studio looks like it uses scheduled publishing: it has the plugin (installed, or
 * imported by a config an earlier run already migrated), or its config sets `scheduledPublishing`
 * to anything but `{enabled: false}`.
 */
export async function usesScheduledPublishing(workDir: string): Promise<boolean> {
  const manifest = await readFile(path.join(workDir, 'package.json'), 'utf8')
    .then((text) => JSON.parse(text) as Record<string, Record<string, string> | undefined>)
    .catch(() => ({}) as Record<string, undefined>)
  if (
    manifest.dependencies?.[SCHEDULED_PUBLISHING_PACKAGE] ||
    manifest.devDependencies?.[SCHEDULED_PUBLISHING_PACKAGE]
  ) {
    return true
  }

  const configPath = await tryFindStudioConfigPath(workDir)
  const config = configPath ? await readFile(configPath, 'utf8').catch(() => '') : ''
  if (config.includes(SCHEDULED_PUBLISHING_PACKAGE)) return true
  if (!/\bscheduledPublishing\s*:/.test(config)) return false
  return !/\bscheduledPublishing\s*:\s*\{[^}]*\benabled\s*:\s*false\b/.test(config)
}

export const SCHEDULED_PUBLISHING_OPTION = 'scheduled-publishing'

/**
 * Which workspaces use scheduled publishing: `all`, `none`, or their names, comma separated. Takes
 * `--option scheduled-publishing=…` when given, asks otherwise, and assumes what the config
 * suggests when it can't ask.
 */
export async function askScheduledPublishing({
  answers,
  dry,
  output,
  workDir,
}: {
  answers: Record<string, string>
  dry: boolean
  output: Output
  workDir: string
}): Promise<string> {
  const given = answers[SCHEDULED_PUBLISHING_OPTION]
  if (given !== undefined) {
    if (!given) {
      throw new Error(
        `--option ${SCHEDULED_PUBLISHING_OPTION} needs a value: all, none, or workspace names.`,
      )
    }
    return given
  }

  const suggested = await usesScheduledPublishing(workDir)
  if (dry || !isInteractive()) {
    output.log(
      `${
        suggested
          ? `Assuming every workspace uses scheduled publishing: the codemod adds the ${SCHEDULED_PUBLISHING_PACKAGE} plugin.`
          : `Assuming the studio doesn't use scheduled publishing.`
      } To choose, pass --option ${SCHEDULED_PUBLISHING_OPTION}=all, none, or the names of the workspaces that use it.`,
    )
    return suggested ? 'all' : 'none'
  }

  const uses = await confirm({
    default: suggested,
    message: `Does this studio use scheduled publishing? Studio v7 needs the ${SCHEDULED_PUBLISHING_PACKAGE} plugin for it. (To choose per workspace, pass --option ${SCHEDULED_PUBLISHING_OPTION}=<workspace names>.)`,
  })
  return uses ? 'all' : 'none'
}
