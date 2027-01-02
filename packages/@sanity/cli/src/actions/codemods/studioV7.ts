import {mkdtemp, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {getLocalPackageVersion} from '@sanity/cli-core'
import {confirm} from '@sanity/cli-core/ux'

import {
  packagesImportedFrom,
  projectPath,
  readFindings,
  splitRootIcons,
} from './studioV7/findings.js'
import {
  findMajorUpgrades,
  MAJOR_UPGRADES_OPTION,
  type MajorUpgrade,
  majorUpgradesList,
  majorUpgradesMessage,
  unaccepted,
  untriedUpgradeNote,
} from './studioV7/majorUpgrades.js'
import {iconPathsByPackage, upgradePackages} from './studioV7/packages.js'
import {hasReport, renderReport, reportDocument, writeReportFile} from './studioV7/report.js'
import {
  decideScheduledPublishing,
  needsPlugin,
  SCHEDULED_PUBLISHING_OPTION,
  SCHEDULED_PUBLISHING_PACKAGE,
} from './studioV7/scheduledPublishing.js'
import {unparsedFiles} from './studioV7/unparsed.js'
import {type CodeMod} from './types.js'

const purpose = 'Migrate a Studio to v7'
const description = `
Moves imports of exports that Studio v7 moved, renames the ones it renamed, replaces removed
exports that have a direct replacement, and drops imports of removed exports the code doesn't use.
Removed exports still in use are listed at the end, with what to do instead.

Imports each icon from its own path (@sanity/icons/Image) rather than the @sanity/icons root, unless
the project uses a version below 4.1.0, or has a peer range that allows one. Those versions have no
such paths, so it lists the files instead.

Decides, per workspace, whether it keeps legacy scheduled publishing, which v7 moves into the
${SCHEDULED_PUBLISHING_PACKAGE} plugin: yes when the workspace switched it on, or its dataset has
scheduled content (looked up with your \`sanity login\`), and asks when it can't tell. Then it
adds the plugin to those workspaces in sanity.config.ts. Pass --option
${SCHEDULED_PUBLISHING_OPTION}=all, none, or workspace names to decide instead. With --dry --json,
it prints what it found and what it still needs to know, without changing anything.

Upgrades sanity to ^7, and every other @sanity package and package with "sanity" in its name to
its latest version. If that crosses a major version of a package, it stops before changing
anything and lists those packages, for you to update first, or, at a terminal, asks whether to
upgrade them anyway, to try the new versions. Pass --option
${MAJOR_UPGRADES_OPTION}=<names>, or all, to let it upgrade them once you've made the changes their
changelogs describe.
`.trim()

export const studioV7: CodeMod = {
  answers: {
    [MAJOR_UPGRADES_OPTION]:
      'Packages the codemod may upgrade across a major version, comma separated, or all: you have made the changes their changelogs describe',
    [SCHEDULED_PUBLISHING_OPTION]:
      'Which workspaces use scheduled publishing: all, none, or their names, comma separated',
  },
  description,
  extensions: ['cjs', 'cts', 'js', 'jsx', 'mjs', 'mts', 'ts', 'tsx'],
  filename: 'studioV7.ts',
  finalize: async ({dry, options, output, workDir}) => {
    const {findings, hadIconPaths, rootIcons} = splitRootIcons(
      await readFindings(options.reportPath),
      workDir,
    )
    const imported = new Set(packagesImportedFrom(findings))
    // An earlier run may have moved the imports and stopped before it installed the package
    if (hadIconPaths) imported.add('@sanity/icons')
    const required = [
      ...((await needsPlugin(options)) ? [SCHEDULED_PUBLISHING_PACKAGE] : []),
      ...imported,
    ]
    // The report says what's left to do, so print it even when the upgrade fails
    let upgradeError: unknown
    let packageNotes: string[] = []
    // Packages the user chose at the prompt to upgrade across a major version, to test now
    const untried: MajorUpgrade[] = options.untriedUpgrades
      ? JSON.parse(options.untriedUpgrades)
      : []
    try {
      packageNotes = (await upgradePackages(required, {dry, output, rootIcons, workDir})) ?? []
    } catch (error) {
      upgradeError = error
    }

    // Without the loaded config, workspaces the codemod can't see in the source weren't checked
    const unparsed = await unparsedFiles(workDir)
    const notices = [
      ...(options.configError
        ? [
            `The codemod couldn't load the studio config (${options.configError}), so it only migrated the workspaces written out in sanity.config. Check any others, such as ones built in another module or by a function, by hand.${options.configCause ? ` ${options.configCause} Upgrade the mismatched packages to the same major as \`sanity\` and run the codemod again.` : ''}`,
          ]
        : []),
      ...(unparsed.length > 0
        ? [
            `The codemod can't parse these files, which import from Sanity: ${unparsed.join(', ')}. Check their imports against the list of changed exports by hand.`,
          ]
        : []),
    ]
    // Only an install that went through upgraded them
    packageNotes = [
      ...untried.map((upgrade) => untriedUpgradeNote(upgrade, !upgradeError)),
      ...packageNotes,
    ]
    output.log(`\n${renderReport(findings, workDir, {dry, notices, packages: packageNotes})}`)
    // Written before rethrowing a failed install, which is when the notes matter most
    const notes = {notices, packages: packageNotes}
    const reportFile =
      !dry && hasReport(findings, notes)
        ? await writeReportFile(findings, workDir, notes)
        : undefined
    if (upgradeError) throw upgradeError
    return {
      result: {
        ...reportDocument(findings, workDir, notes),
        ...(reportFile ? {reportFile: projectPath(workDir, reportFile)} : {}),
      },
    }
  },
  prepare: async ({answers, blueprints, dry, interactive, output, workDir}) => {
    const decided = await decideScheduledPublishing({
      answers,
      blueprints,
      dry,
      interactive,
      output,
      workDir,
    })
    // A major release can break more than v7 compatibility, so the user takes those first
    const majorUpgrades = await findMajorUpgrades(workDir)
    const blocking = unaccepted(majorUpgrades.packages, answers[MAJOR_UPGRADES_OPTION])
    const majorStop =
      blocking.length > 0 ? majorUpgradesMessage(blocking, majorUpgrades.packages) : undefined
    if (majorStop && dry) output.log(`\n${majorStop}\n`)
    if (majorUpgrades.unchecked.length > 0) {
      output.warn(
        `Could not look up the latest version of ${majorUpgrades.unchecked.join(', ')}, so the codemod didn't check whether upgrading crosses a major version.`,
      )
    }
    // Someone at a terminal may just want to try the new versions and see what breaks
    let upgradeAnyway = false
    if (majorStop && !dry && interactive && !decided.stop) {
      output.log(`\n${majorUpgradesList(blocking)}\n`)
      upgradeAnyway = await confirm({
        default: false,
        message: `Upgrade ${blocking.length === 1 ? 'it' : 'them'} anyway, to try the new ${blocking.length === 1 ? 'version' : 'versions'} and see what breaks?`,
      })
    }
    const stop = [decided.stop, dry || upgradeAnyway ? undefined : majorStop]
      .filter(Boolean)
      .join('\n\n')
    const reportDir = await mkdtemp(path.join(tmpdir(), 'sanity-studio-v7-'))
    // The loaded workspaces go in a file: a large config would overflow the transform's command line
    const {studioWorkspaces, ...rest} = decided.options
    const workspacesPath = path.join(reportDir, 'workspaces.json')
    if (studioWorkspaces) await writeFile(workspacesPath, studioWorkspaces)

    return {
      options: {
        iconPaths: JSON.stringify(await iconPathsByPackage(workDir)),
        reportPath: path.join(reportDir, 'report.jsonl'),
        ...rest,
        ...(studioWorkspaces ? {studioWorkspacesPath: workspacesPath} : {}),
        ...(decided.result.configError ? {configError: decided.result.configError} : {}),
        ...(decided.result.configCause ? {configCause: decided.result.configCause} : {}),
        ...(upgradeAnyway ? {untriedUpgrades: JSON.stringify(blocking)} : {}),
      },
      paths: [workDir],
      result: {majorUpgrades, scheduledPublishing: decided.result},
      ...(stop ? {stop} : {}),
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
  workerLimit: 4,
}
