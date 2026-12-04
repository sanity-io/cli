import {mkdtemp} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {getLocalPackageVersion} from '@sanity/cli-core'

import {packagesImportedFrom, readFindings} from './studioV7/findings.js'
import {upgradePackages} from './studioV7/packages.js'
import {renderReport, writeReportFile} from './studioV7/report.js'
import {
  askScheduledPublishing,
  SCHEDULED_PUBLISHING_PACKAGE,
} from './studioV7/scheduledPublishing.js'
import {type CodeMod} from './types.js'

const purpose = 'Migrate a Studio to v7'
const description = `
Moves imports of exports that Studio v7 moved, renames the ones it renamed, replaces removed
exports that have a direct replacement, and drops imports of removed exports the code doesn't use.
Removed exports still in use are listed at the end, with what to do instead.

Asks whether the studio uses scheduled publishing, which v7 moves into the
${SCHEDULED_PUBLISHING_PACKAGE} plugin, and updates sanity.config.ts to match.

Upgrades sanity to ^7, and every other @sanity package and package with "sanity" in its name to
its latest version.
`.trim()

export const studioV7: CodeMod = {
  description,
  extensions: ['cjs', 'cts', 'js', 'jsx', 'mjs', 'mts', 'ts', 'tsx'],
  filename: 'studioV7.ts',
  finalize: async ({dry, options, output, workDir}) => {
    const findings = await readFindings(options.reportPath)
    const required = [
      ...(options.scheduledPublishing === 'yes' ? [SCHEDULED_PUBLISHING_PACKAGE] : []),
      ...packagesImportedFrom(findings),
    ]
    // The report says what's left to do, so print it even when the upgrade fails
    let upgradeError: unknown
    try {
      await upgradePackages(required, {dry, output, workDir})
    } catch (error) {
      upgradeError = error
    }

    output.log(`\n${renderReport(findings, workDir)}`)
    if (!dry && findings.length > 0) await writeReportFile(findings, workDir)
    if (upgradeError) throw upgradeError
  },
  prepare: async ({dry, output, workDir}) => {
    const scheduledPublishing = await askScheduledPublishing({dry, output, workDir})
    const reportDir = await mkdtemp(path.join(tmpdir(), 'sanity-studio-v7-'))

    return {
      options: {
        reportPath: path.join(reportDir, 'report.jsonl'),
        scheduledPublishing: scheduledPublishing ? 'yes' : 'no',
      },
      paths: [workDir],
    }
  },
  purpose,
  verify: async ({workDir}) => {
    if (!(await getLocalPackageVersion('sanity', workDir))) {
      throw new Error(
        'Could not find `sanity` installed in this project. Run the codemod in a studio.',
      )
    }
  },
}
