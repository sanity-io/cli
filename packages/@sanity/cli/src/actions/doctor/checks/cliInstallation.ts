import {existsSync} from 'node:fs'
import {join} from 'node:path'

import {BLUEPRINT_FILE_NAMES} from '@sanity/blueprints/resolve'

import {detectCliInstallation} from '../../../util/packageManager/installationInfo/detectCliInstallation.js'
import {
  type CheckMessage,
  type CheckResult,
  type DoctorCheck,
  type DoctorContext,
} from '../types.js'

const STUDIO_CONFIG_FILE_NAMES = [
  'sanity.config.ts',
  'sanity.config.tsx',
  'sanity.config.js',
  'sanity.config.jsx',
]

const CLI_CONFIG_FILE_NAMES = ['sanity.cli.ts', 'sanity.cli.js']

/**
 * Whether the given directory (not its parents) contains a Studio config,
 * a CLI/app config, or a Blueprint file.
 */
function hasSanityConfigFile(cwd: string): boolean {
  return [...STUDIO_CONFIG_FILE_NAMES, ...CLI_CONFIG_FILE_NAMES, ...BLUEPRINT_FILE_NAMES].some(
    (fileName) => existsSync(join(cwd, fileName)),
  )
}

export const cliInstallationCheck: DoctorCheck = {
  name: 'cli',
  title: 'CLI installation',

  async run(context: DoctorContext): Promise<CheckResult> {
    const info = await detectCliInstallation({cwd: context.cwd})
    const messages: CheckMessage[] = []

    // Check if we're in a Sanity project directory: a config or Blueprint file in
    // this directory, or the `sanity` package declared/installed. A Blueprint-only
    // project has no `sanity` dependency, and analyzeIssues only reports
    // sanity-specific issues when the package is present, so it gets a clean result.
    const sanityPkg = info.packages.sanity
    const isSanityProject =
      Boolean(sanityPkg?.declared || sanityPkg?.installed) || hasSanityConfigFile(context.cwd)

    if (!isSanityProject) {
      messages.push({
        text: 'No Sanity configuration found in this directory (sanity.config.ts, sanity.cli.ts, or sanity.blueprint.ts). Run this command from your project root for full diagnostics.',
        type: 'info',
      })
      return {messages, status: 'passed'}
    }

    // Map issues to messages
    if (info.issues.length === 0) {
      // Everything is fine — brief success
      const version = sanityPkg?.installed?.version
      messages.push({
        text: version ? `sanity@${version}: no issues found` : 'No issues found',
        type: 'success',
      })
    } else {
      // Add each issue as a self-contained message
      for (const issue of info.issues) {
        const suggestions: string[] = []
        if (issue.suggestion) {
          suggestions.push(issue.suggestion)
        }

        messages.push({
          suggestions: suggestions.length > 0 ? suggestions : undefined,
          text: issue.message,
          type:
            issue.severity === 'error'
              ? 'error'
              : issue.severity === 'warning'
                ? 'warning'
                : 'info',
        })
      }
    }

    // Determine overall status
    const hasErrors = info.issues.some((i) => i.severity === 'error')
    const hasWarnings = info.issues.some((i) => i.severity === 'warning')
    const status = hasErrors ? 'error' : hasWarnings ? 'warning' : 'passed'

    return {messages, status}
  },
}
