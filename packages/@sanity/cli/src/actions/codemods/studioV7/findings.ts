import {readFile} from 'node:fs/promises'
import path from 'node:path'

import {type Finding} from '../../../../codemods/studioV7/types.js'

/** Reads the JSONL report the transform workers wrote. A missing report means no findings. */
export async function readFindings(reportPath: string | undefined): Promise<Finding[]> {
  if (!reportPath) return []
  const text = await readFile(reportPath, 'utf8').catch(() => '')
  return withoutCoveredPluginFindings(
    text
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as Finding),
  )
}

/**
 * Drops what the loaded config says about a plugin's options when the plugin's own source, in a
 * file the transform read, has a finding of the same migration: it migrated the options there,
 * or says what's left.
 */
export function withoutCoveredPluginFindings(findings: Finding[]): Finding[] {
  const covered = new Set(
    findings.flatMap((finding) =>
      finding.type === 'config' && finding.plugin && !finding.loaded
        ? [`${finding.migration}\0${finding.plugin}`]
        : [],
    ),
  )
  return findings.filter(
    (finding) =>
      !(
        finding.type === 'config' &&
        finding.loaded &&
        covered.has(`${finding.migration}\0${finding.plugin}`)
      ),
  )
}

/** Files that read icons from the root of an `@sanity/icons` that has them nowhere else. */
export interface RootIcons {
  files: string[]
  /** The package that declares that version, relative to the project: empty for the project. */
  package: string
}

/**
 * The findings to report, by package the files that read icons from the root, and whether the
 * project's own files, not those of a package with its own `@sanity/icons`, had icon paths already.
 */
export function splitRootIcons(
  findings: Finding[],
  workDir: string,
): {findings: Finding[]; hadIconPaths: boolean; rootIcons: RootIcons[]} {
  const byPackage = new Map<string, string[]>()
  for (const finding of findings) {
    if (finding.type !== 'root-icons') continue
    const dir = projectPath(workDir, finding.package)
    byPackage.set(dir, [...(byPackage.get(dir) ?? []), projectPath(workDir, finding.file)])
  }
  return {
    findings: findings.filter(
      (finding) => finding.type !== 'root-icons' && finding.type !== 'icon-paths',
    ),
    hadIconPaths: findings.some(
      (finding) => finding.type === 'icon-paths' && projectPath(workDir, finding.package) === '',
    ),
    rootIcons: [...byPackage]
      .map(([dir, files]) => ({files: files.toSorted(), package: dir}))
      .toSorted((a, b) => a.package.localeCompare(b.package)),
  }
}

/**
 * A file's path relative to the project, with forward slashes on every platform, as the report
 * and `sanity-v7-migration.json` show it. `paths` is `node:path`, or `path.win32` in tests.
 */
export function projectPath(
  workDir: string,
  file: string,
  paths: Pick<typeof path, 'relative'> = path,
): string {
  return paths.relative(workDir, file).replaceAll('\\', '/')
}

/** The package an import path belongs to: `@sanity/client/csm` is in `@sanity/client`. */
export function packageOf(importPath: string): string {
  const [first = importPath, second] = importPath.split('/')
  return first.startsWith('@') && second ? `${first}/${second}` : first
}

/** Packages that moved and replaced exports now come from, other than `sanity` itself. */
export function packagesImportedFrom(findings: Finding[]): string[] {
  const packages = findings.flatMap((finding) =>
    finding.type === 'moved' || finding.type === 'replaced' ? [packageOf(finding.to)] : [],
  )
  return [...new Set(packages)].filter((name) => name !== 'sanity').toSorted()
}
