import {readFileSync} from 'node:fs'
import path from 'node:path'

/** Importer of modules outside `node_modules`, so local paths never leave the machine. */
const PROJECT_IMPORTER = 'project'

const NODE_MODULES = '/node_modules/'

/**
 * Attributes a module to the npm package it lives in, or to the project.
 *
 * Covers npm and Yarn (`node_modules/<pkg>/…`), pnpm (`.pnpm/<pkg>@<ver>/node_modules/<pkg>/…`)
 * and Yarn PnP (`.yarn/cache/<pkg>-npm-….zip/node_modules/<pkg>/…`). Workspace packages are
 * resolved to their real path by Vite, so they count as the project.
 *
 * @param id - Module id as seen by Vite
 * @param readVersion - Returns the version of the package in the given directory
 * @returns `project`, `name@version`, or `name` when the version is unreadable
 * @internal
 */
export function importerOf(id: string, readVersion = readPackageVersion): string {
  const normalized = id.replaceAll('\\', '/').split('?')[0]
  const index = normalized.lastIndexOf(NODE_MODULES)
  if (index === -1) return PROJECT_IMPORTER

  const rest = normalized.slice(index + NODE_MODULES.length).split('/')
  const nameLength = rest[0].startsWith('@') ? 2 : 1
  const nameParts = rest.slice(0, nameLength)
  if (nameParts.length < nameLength || nameParts.some((part) => !part)) return PROJECT_IMPORTER

  const name = nameParts.join('/')
  const version = readVersion(normalized.slice(0, index + NODE_MODULES.length) + name)
  return version ? `${name}@${version}` : name
}

/**
 * Creates a version reader that reads each package's `package.json` once.
 *
 * @internal
 */
export function createCachedVersionReader(): (packageDir: string) => string | undefined {
  const cache = new Map<string, string | undefined>()
  return (packageDir) => {
    if (!cache.has(packageDir)) cache.set(packageDir, readPackageVersion(packageDir))
    return cache.get(packageDir)
  }
}

function readPackageVersion(packageDir: string): string | undefined {
  try {
    const {version} = JSON.parse(readFileSync(path.join(packageDir, 'package.json'), 'utf8'))
    return typeof version === 'string' ? version : undefined
  } catch {
    return undefined
  }
}
