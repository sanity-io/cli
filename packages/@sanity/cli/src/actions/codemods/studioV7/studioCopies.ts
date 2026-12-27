import {readFile, realpath} from 'node:fs/promises'
import path from 'node:path'

import {getLocalPackageDir} from '@sanity/cli-core'
import {intersects, lt, major, valid, validRange} from 'semver'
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

export async function workspaceStudioNotes(
  workDir: string,
  studioRange: string,
  catalogs: Catalogs | undefined,
): Promise<string[]> {
  const {root, type} = await detectWorkspace(workDir)
  if (type === 'standalone') return []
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
  const manifests = new Set([rootFile, ...siblings.toSorted().map((file) => path.normalize(file))])
  const notes = await Promise.all(
    [...manifests].flatMap((file) =>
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

/** Check copies the project can actually resolve, including hoisted peers and nested dependencies. */
export async function installedStudioNotes(workDir: string): Promise<string[]> {
  const rootFile = path.join(workDir, 'package.json')
  const project = await readManifest(rootFile)
  if (!project) return []

  const visited = new Set<string>([workDir])
  const copies = new Map<string, string>()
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
        const dependencies = {
          ...(dir === workDir ? manifest.devDependencies : {}),
          ...manifest.dependencies,
          ...manifest.optionalDependencies,
          ...manifest.peerDependencies,
        }
        return Promise.all(Object.keys(dependencies).map((name) => installedPackageDir(name, dir)))
      }),
    )
    for (const dir of next.flat()) {
      if (!dir || visited.has(dir)) continue
      visited.add(dir)
      queue.push(dir)
    }
  }

  return [...copies]
    .toSorted(([a], [b]) => a.localeCompare(b))
    .map(
      ([dir, version]) =>
        `Installed \`sanity@${version}\` at \`${projectPath(workDir, dir)}\` is still reachable. Check which dependency or workspace uses it and align its Sanity version before shipping.`,
    )
}

async function installedVersion(name: string, workDir: string): Promise<string | undefined> {
  const dir = await installedPackageDir(name, workDir)
  const manifest = dir ? await readManifest(path.join(dir, 'package.json')) : undefined
  return valid(manifest?.version) ?? undefined
}

/** Installed packages released with `sanity`, whose major differs from the installed `sanity`. */
export async function mismatchedStudioPackages(
  workDir: string,
  pinned: Readonly<Record<string, string>>,
): Promise<string[]> {
  const sanityVersion = await installedVersion('sanity', workDir)
  if (!sanityVersion) return []

  const releasedWithSanity = Object.keys(pinned).filter(
    (name) => name !== 'sanity' && pinned[name] === pinned.sanity,
  )
  const installed = await Promise.all(
    releasedWithSanity.map(async (name) => ({
      name,
      version: await installedVersion(name, workDir),
    })),
  )
  return installed.flatMap(({name, version}) =>
    version && major(version) !== major(sanityVersion)
      ? [
          `Installed \`sanity@${sanityVersion}\` sits beside \`${name}@${version}\`, which is released with \`sanity\` and must share its major.`,
        ]
      : [],
  )
}
