import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'

import {resolveLocalPackagePath} from '@sanity/cli-core/package-manager'

import {buildDebug} from '../buildDebug.js'
import {type DeprecatedExports} from './types.js'

/**
 * Reads the deprecated export names the installed `sanity` ships in `sanity/_deprecated-exports.json`.
 * Versions of `sanity` without the file give an empty list, so only internals are reported.
 *
 * Keys are public entries, either as specifiers (`sanity/structure`) or export subpaths (`./structure`).
 *
 * @param workDir - The studio root
 * @internal
 */
export async function readDeprecatedExports(workDir: string): Promise<DeprecatedExports> {
  try {
    const url = resolveLocalPackagePath('sanity/_deprecated-exports.json', workDir)
    const raw: unknown = JSON.parse(await readFile(fileURLToPath(url), 'utf8'))
    return normalizeDeprecatedExports(raw)
  } catch (error) {
    buildDebug('No deprecated exports list found in sanity, reporting internals only', {error})
    return {}
  }
}

/** @internal */
export function normalizeDeprecatedExports(raw: unknown): DeprecatedExports {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}

  const deprecated: DeprecatedExports = {}
  for (const [key, names] of Object.entries(raw)) {
    if (!Array.isArray(names)) continue
    const entry = key === '.' ? 'sanity' : key.startsWith('./') ? `sanity/${key.slice(2)}` : key
    deprecated[entry] = names.filter((name): name is string => typeof name === 'string')
  }
  return deprecated
}
