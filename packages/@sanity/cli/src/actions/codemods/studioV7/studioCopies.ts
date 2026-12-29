import {readFile, realpath} from 'node:fs/promises'
import path from 'node:path'

import {getLocalPackageDir} from '@sanity/cli-core'
import {intersects, lt, valid, validRange} from 'semver'
import {glob} from 'tinyglobby'
import {parseDocument} from 'yaml'

import {detectWorkspace} from '../../../util/packageManager/installationInfo/detectWorkspace.js'
import {type Catalogs, resolveCatalog} from './catalog.js'
import {projectPath} from './findings.js'

interface PackageManifest {
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
  name?: string
  optionalDependencies?: Record<string, string>
  peerDependencies?: Record<string, string>
  version?: string
  workspaces?: string[] | {packages?: string[]}
}

async function readManifest(file: string): Promise<PackageManifest | undefined> {
  try {
    return JSON.parse(await readFile(file, 'utf8'))
  } catch {
    return undefined
  }
}

/** The manifests of every workspace, and of the workspace root, in the monorepo `workDir` is in. */
async function workspaceManifests(workDir: string): Promise<{files: string[]; root: string}> {
  const {root, type} = await detectWorkspace(workDir)
  if (type === 'standalone') return {files: [], root}
  const rootFile = path.join(root, 'package.json')
  const manifest = await readManifest(rootFile)
  const workspaces = manifest?.workspaces
  let patterns = Array.isArray(workspaces) ? workspaces : workspaces?.packages
  const workspaceYaml =
    type === 'pnpm-workspaces'
      ? await readFile(path.join(root, 'pnpm-workspace.yaml'), 'utf8').catch(() => null)
      : null
  if (workspaceYaml !== null) {
    const document = parseDocument(workspaceYaml)
    if (document.errors.length === 0) {
      const workspace: {packages?: unknown} | null = document.toJS()
      const packages = workspace?.packages
      patterns = Array.isArray(packages)
        ? packages.filter((entry) => typeof entry === 'string')
        : ['**']
    }
  }
  const siblings = await glob(
    (patterns ?? []).map((pattern) => path.posix.join(pattern, 'package.json')),
    {absolute: true, cwd: root, followSymbolicLinks: false, ignore: ['**/node_modules/**']},
  )
  const files = new Set([rootFile, ...siblings.toSorted().map((file) => path.normalize(file))])
  return {files: [...files], root}
}

export async function workspaceStudioNotes(
  workDir: string,
  studioRange: string,
  catalogs: Catalogs | undefined,
): Promise<string[]> {
  const {files, root} = await workspaceManifests(workDir)
  const notes = await Promise.all(
    files.flatMap((file) =>
      path.relative(workDir, path.dirname(file)) === ''
        ? []
        : [
            readManifest(file).then((sibling) => {
              const ranges = new Set([
                sibling?.dependencies?.sanity,
                sibling?.devDependencies?.sanity,
                sibling?.optionalDependencies?.sanity,
                sibling?.peerDependencies?.sanity,
              ])
              return [...ranges].flatMap((specifier) => {
                if (!specifier) return []
                const range = resolveCatalog(specifier, 'sanity', catalogs) ?? specifier
                if (!validRange(range) || intersects(range, studioRange, {includePrerelease: true}))
                  return []
                return [
                  `Workspace \`${projectPath(root, file)}\` still declares \`sanity@${range}\`. It can keep an older Studio installed for other packages to load. Update that workspace to support v7, then reinstall from the workspace root.`,
                ]
              })
            }),
          ],
    ),
  )
  return notes.flat()
}

/** Locate the manifest even for packages that only export a framework-specific entry. */
export async function installedPackageDir(name: string, from: string): Promise<string | undefined> {
  try {
    return getLocalPackageDir(name, from)
  } catch {
    let directory = path.resolve(from)
    while (directory !== path.dirname(directory)) {
      if (path.basename(directory) !== 'node_modules') {
        const manifest = path.join(directory, 'node_modules', name, 'package.json')
        const installed = await realpath(manifest).catch(() => null)
        if (installed) return path.dirname(installed)
      }
      directory = path.dirname(directory)
    }
    return undefined
  }
}

/**
 * Check what the project can actually resolve, including hoisted peers and nested dependencies, for
 * older Studio copies and for packages whose `sanity` peer range excludes `studioRange`. A lockfile
 * can keep such a package after the upgrade, when only another package's peers ask for it.
 */
export async function installedStudioNotes(workDir: string, studioRange = '^7'): Promise<string[]> {
  const rootFile = path.join(workDir, 'package.json')
  const project = await readManifest(rootFile)
  if (!project) return []

  // No peer note for these: `workspaceStudioNotes` already says to update them
  const workspaces = new Set(
    await workspaceManifests(workDir)
      .then(({files}) => Promise.all(files.map((file) => realpath(path.dirname(file)))))
      .catch(() => []),
  )
  const visited = new Set<string>([workDir])
  const copies = new Map<string, string>()
  const direct = new Set<string | undefined>([workDir])
  const declared = new Set<string>()
  const outdated = new Map<string, {dirs: string[]; peer: string}>()
  const neededBy = new Map<string, Set<string>>()
  const queue = [workDir]
  while (queue.length > 0) {
    const next = await Promise.all(
      queue.splice(0, 32).map(async (dir) => {
        const manifest =
          dir === workDir ? project : await readManifest(path.join(dir, 'package.json'))
        if (!manifest) return []
        const version = valid(manifest.version)
        if (manifest.name === 'sanity' && version && lt(version, '7.0.0-0')) {
          copies.set(dir, version)
        }
        const peer = manifest.peerDependencies?.sanity
        const installedAs = [manifest.name, manifest.version].filter(Boolean).join('@')
        // Not for packages the project declares: `heldPackageNote` covers those the upgrade holds back
        if (direct.has(dir)) declared.add(installedAs)
        else if (
          peer &&
          !workspaces.has(dir) &&
          validRange(peer) &&
          !intersects(peer, studioRange, {includePrerelease: true})
        ) {
          const dirs = outdated.get(installedAs)?.dirs ?? []
          outdated.set(installedAs, {dirs: [...dirs, dir], peer})
        }
        const dependencies = {
          ...(dir === workDir ? manifest.devDependencies : {}),
          ...manifest.dependencies,
          ...manifest.optionalDependencies,
          ...manifest.peerDependencies,
        }
        const installed = await Promise.all(
          Object.entries(dependencies).map(async ([name, specifier]) => {
            const found = await installedPackageDir(name, dir)
            // pnpm can install a copy of a workspace package instead of linking to it
            if (found && workspaces.has(dir) && specifier.startsWith('workspace:'))
              workspaces.add(found)
            return found
          }),
        )
        for (const found of installed) {
          if (dir === workDir) direct.add(found)
          else if (found) {
            const name = manifest.name ?? projectPath(workDir, dir)
            neededBy.set(found, (neededBy.get(found) ?? new Set()).add(name))
          }
        }
        return installed
      }),
    )
    for (const dir of next.flat()) {
      if (!dir || visited.has(dir)) continue
      visited.add(dir)
      queue.push(dir)
    }
  }

  const copyNotes = [...copies]
    .toSorted(([a], [b]) => a.localeCompare(b))
    .map(
      ([dir, version]) =>
        `Installed \`sanity@${version}\` at \`${projectPath(workDir, dir)}\` is still reachable. Check which dependency or workspace uses it and align its Sanity version before shipping.`,
    )
  const peerNotes = [...outdated]
    .filter(([installedAs]) => !declared.has(installedAs))
    .toSorted(([a], [b]) => a.localeCompare(b))
    .map(([installedAs, {dirs, peer}]) => {
      const parents = [...new Set(dirs.flatMap((dir) => [...(neededBy.get(dir) ?? [])]))]
        .toSorted((a, b) => a.localeCompare(b))
        .map((name) => `\`${name}\``)
        .join(', ')
      return `Studio v7 blocker: the installed \`${installedAs}\` requires \`sanity@${peer}\` as a peer. It's installed for ${parents}, and the codemod only upgrades packages listed in \`package.json\`. If it's a peer dependency there, add a version that supports Studio v7 to \`package.json\`: updating the lockfile alone can keep the old one. If it isn't, or no version supports Studio v7, upgrade or replace ${parents}.`
    })
  return [...copyNotes, ...peerNotes]
}
