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

const SANITY_CONFIG_FILE_NAMES = [
  'sanity.config.ts',
  'sanity.config.tsx',
  'sanity.config.js',
  'sanity.config.jsx',
  'sanity.cli.ts',
  'sanity.cli.js',
]

export const cliInstallationCheck: DoctorCheck = {
  name: 'cli',
  title: 'CLI installation',

  async run(context: DoctorContext): Promise<CheckResult> {
    const info = await detectCliInstallation({cwd: context.cwd})
    const messages: CheckMessage[] = []

    const configFileNames = context.withBlueprints
      ? [...SANITY_CONFIG_FILE_NAMES, ...BLUEPRINT_FILE_NAMES]
      : SANITY_CONFIG_FILE_NAMES
    const sanityPkg = info.packages.sanity
    const isSanityProject =
      sanityPkg?.declared ||
      sanityPkg?.installed ||
      configFileNames.some((fileName) => existsSync(join(context.cwd, fileName)))

    if (!isSanityProject) {
      const configExamples = context.withBlueprints
        ? 'sanity.config.ts, sanity.cli.ts, or sanity.blueprint.ts'
        : 'sanity.config.ts or sanity.cli.ts'
      messages.push({
        text: `No Sanity configuration found in this directory (${configExamples}). Run this command from your project root for full diagnostics.`,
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
