import {readdir, readFile} from 'node:fs/promises'
import path from 'node:path'

import {projectPath} from './findings.js'

/** File types that can import from Sanity but that the transform can't parse. */
const UNPARSED = /\.(?:astro|mdx|svelte|vue)$/

const SKIPPED = new Set(['.git', '.sanity', 'dist', 'node_modules'])

const SANITY_IMPORT =
  /\bfrom\s+['"](?:sanity|@sanity\/[^'"]+)(?:\/[^'"]*)?['"]|\bimport\s*\(\s*['"]sanity/

/**
 * Files the transform can't parse (`.vue`, `.svelte`, `.astro`, `.mdx`) that import from Sanity,
 * relative to `workDir`, for the user to migrate by hand.
 */
export async function unparsedFiles(workDir: string): Promise<string[]> {
  const files: string[] = []
  const visit = async (dir: string): Promise<void> => {
    const entries = await readdir(dir, {withFileTypes: true}).catch(() => [])
    for (const entry of entries) {
      if (SKIPPED.has(entry.name)) continue
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) await visit(full)
      else if (UNPARSED.test(entry.name) && SANITY_IMPORT.test(await readFile(full, 'utf8'))) {
        files.push(projectPath(workDir, full))
      }
    }
  }
  await visit(workDir)
  return files.toSorted()
}
