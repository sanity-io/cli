import {execFileSync} from 'node:child_process'

const repoRoot = new URL('..', import.meta.url)
const cliPackages = [
  '@sanity/cli-core',
  '@sanity/cli-setup',
  '@sanity/cli-build',
  '@sanity/workbench-cli',
  '@sanity/cli',
  'create-sanity',
]

/** Packs the CLI and its workspace dependencies from the current checkout. */
export function packCliWorkspace(destination: string): string[] {
  return cliPackages.map((name) => {
    const output = execFileSync(
      'pnpm',
      ['--filter', name, '--fail-if-no-match', 'pack', '--pack-destination', destination],
      {cwd: repoRoot, encoding: 'utf8'},
    )

    // Lifecycle scripts can write to stdout before pnpm prints the tarball path.
    const tarball = output
      .trim()
      .split('\n')
      .findLast((line) => line.endsWith('.tgz'))
    if (!tarball) throw new Error(`No .tgz filename found for ${name}:\n${output}`)
    return tarball
  })
}
