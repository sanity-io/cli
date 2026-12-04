import {readFile} from 'node:fs/promises'
import path from 'node:path'

import {isInteractive, type Output, tryFindStudioConfigPath} from '@sanity/cli-core'
import {confirm} from '@sanity/cli-core/ux'

export const SCHEDULED_PUBLISHING_PACKAGE = '@sanity/scheduled-publishing'

/**
 * Whether the studio looks like it uses scheduled publishing: it has the plugin, or its config
 * sets `scheduledPublishing` to anything but `{enabled: false}`.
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
  if (!/\bscheduledPublishing\s*:/.test(config)) return false
  return !/\bscheduledPublishing\s*:\s*\{[^}]*\benabled\s*:\s*false\b/.test(config)
}

/** Asks whether the studio needs scheduled publishing, or assumes what its config suggests. */
export async function askScheduledPublishing({
  dry,
  output,
  workDir,
}: {
  dry: boolean
  output: Output
  workDir: string
}): Promise<boolean> {
  const suggested = await usesScheduledPublishing(workDir)
  if (dry || !isInteractive()) {
    output.log(
      suggested
        ? `Assuming the studio uses scheduled publishing: the codemod adds the ${SCHEDULED_PUBLISHING_PACKAGE} plugin.`
        : `Assuming the studio doesn't use scheduled publishing. Run the codemod in a terminal to choose.`,
    )
    return suggested
  }

  return confirm({
    default: suggested,
    message: `Does this studio use scheduled publishing? Studio v7 needs the ${SCHEDULED_PUBLISHING_PACKAGE} plugin for it.`,
  })
}
