import fs from 'node:fs/promises'
import path from 'node:path'

import {subdebug} from '@sanity/cli-core'
import {isStaging} from '@sanity/cli-core/util'

import {type StartupAssets} from './fetchStartupAssets.js'

const devDebug = subdebug('dev')

const workbenchJsTemplate = `\
// This file is auto-generated on 'sanity dev'
// Modifications to this file are automatically discarded
import {renderDashboard} from "@sanity/workbench-cli/_internal_render"

renderDashboard(
  document.getElementById("workbench"),
  {organizationId: %SANITY_WORKBENCH_ORGANIZATION_ID%},
  {reactStrictMode: %SANITY_WORKBENCH_REACT_STRICT_MODE%}
)
`

const indexHtmlTemplate = `\
<!DOCTYPE html>
<!-- This file is auto-generated on 'sanity dev' -->
<!-- Modifications to this file are automatically discarded -->
<html>
  <head>
    <meta charset="UTF-8" />
%SANITY_WORKBENCH_PREFETCH_HINTS%
  </head>
  <body>
    <div id="workbench"></div>
    <script>globalThis.__SANITY_STAGING__ = %SANITY_WORKBENCH_STAGING%</script>
    <script type="module" src="./workbench.js"></script>
  </body>
</html>
`

/**
 * Generates the `.sanity/workbench` directory with static entry files for
 * the workbench Vite dev server.
 *
 * @param cwd - Current working directory (Sanity root dir)
 * @returns The absolute path to the written workbench runtime directory
 * @internal
 */
export async function writeWorkbenchRuntime(options: {
  cwd: string
  organizationId?: string
  reactStrictMode: boolean
  remoteUrl?: string
  startupAssets?: StartupAssets
}): Promise<string> {
  const {cwd, organizationId, reactStrictMode, remoteUrl, startupAssets} = options
  const workbenchDir = path.join(cwd, '.sanity', 'workbench')

  const workbenchJs = workbenchJsTemplate
    .replace(
      /%SANITY_WORKBENCH_ORGANIZATION_ID%/,
      organizationId === undefined ? 'undefined' : JSON.stringify(organizationId),
    )
    .replace(/%SANITY_WORKBENCH_REACT_STRICT_MODE%/, JSON.stringify(reactStrictMode))

  const prefetchHints = buildPrefetchHints(remoteUrl, startupAssets)

  // The runtime flag builds get via decorateIndexWithStagingScript — a vite
  // `define` never reaches pre-bundled dependencies like the SDK.
  const indexHtml = indexHtmlTemplate
    .replace(/%SANITY_WORKBENCH_PREFETCH_HINTS%/, prefetchHints)
    .replace(/%SANITY_WORKBENCH_STAGING%/, JSON.stringify(isStaging()))

  devDebug('Making workbench runtime directory')
  await fs.mkdir(workbenchDir, {recursive: true})

  devDebug('Writing workbench.js to workbench runtime directory')
  await fs.writeFile(path.join(workbenchDir, 'workbench.js'), workbenchJs)

  devDebug('Writing index.html to workbench runtime directory')
  await fs.writeFile(path.join(workbenchDir, 'index.html'), indexHtml)

  return workbenchDir
}

function buildPrefetchHints(remoteUrl: string | undefined, startupAssets?: StartupAssets): string {
  const hints: string[] = []

  try {
    const url = new URL(remoteUrl ?? '')
    hints.push(
      `    <link rel="preconnect" href="${url.origin}" />`,
      `    <link rel="preload" as="fetch" href="${url.toString()}" crossorigin />`,
    )
  } catch {
    // No usable remote URL: no remote hints.
  }

  for (const href of startupAssets?.js ?? []) {
    hints.push(`    <link rel="modulepreload" href="${href}" />`)
  }

  for (const href of startupAssets?.css ?? []) {
    hints.push(`    <link rel="preload" as="style" href="${href}" crossorigin />`)
  }

  return hints.join('\n')
}
