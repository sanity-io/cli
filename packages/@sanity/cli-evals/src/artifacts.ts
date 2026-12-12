import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readdir, readFile} from 'node:fs/promises'
import {basename, join} from 'node:path'

import {z} from 'zod'

const manifestSchema = z.object({
  commit: z.string().regex(/^[a-f0-9]{40}$/),
  dirty: z.boolean(),
  packages: z
    .array(
      z.object({
        file: z.string().regex(/^[\w.-]+\.tgz$/),
        sha256: z.string().regex(/^[a-f0-9]{64}$/),
      }),
    )
    .min(1),
})

export type BuildManifest = z.infer<typeof manifestSchema>

async function checksum(path: string) {
  return createHash('sha256')
    .update(await readFile(path))
    .digest('hex')
}

export async function createManifest(dir: string, paths: string[]) {
  return manifestSchema.parse({
    commit: execFileSync('git', ['rev-parse', 'HEAD'], {encoding: 'utf8'}).trim(),
    dirty: Boolean(execFileSync('git', ['status', '--porcelain'], {encoding: 'utf8'}).trim()),
    packages: await Promise.all(
      paths.map(async (path) => ({
        file: basename(path),
        sha256: await checksum(join(dir, basename(path))),
      })),
    ),
  })
}

export async function readManifest(dir: string): Promise<BuildManifest> {
  const manifest = manifestSchema.parse(
    JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8')),
  )
  const files = (await readdir(dir)).toSorted()
  const expected = ['manifest.json', ...manifest.packages.map(({file}) => file)].toSorted()
  if (files.join('\n') !== expected.join('\n')) {
    throw new Error(
      'CLI artifact directory must contain exactly the tarballs listed in manifest.json',
    )
  }

  for (const {file, sha256} of manifest.packages) {
    if ((await checksum(join(dir, file))) !== sha256)
      throw new Error(`CLI artifact checksum mismatch: ${file}`)
  }
  return manifest
}
