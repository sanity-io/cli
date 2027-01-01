import {execFileSync} from 'node:child_process'
import {existsSync} from 'node:fs'
import {createRequire} from 'node:module'
import {dirname, join} from 'node:path'
import {setTimeout} from 'node:timers/promises'

const require = createRequire(import.meta.url)
const npmRetryMinimumDelays = [30_000, 60_000]
const npmRetryJitterMs = 10_000
const npmMissingVersionError = /^npm (?:error|ERR!) code ETARGET\s*$/m

/**
 * Runs `pnpm pack` on the given package and returns the absolute path to the tarball.
 */
export function packPackage(packageName: string, packDestination: string): string {
  const pkgJsonPath = require.resolve(`${packageName}/package.json`)
  const pkgDir = dirname(pkgJsonPath)

  const output = execFileSync('pnpm', ['pack', '--pack-destination', packDestination], {
    cwd: pkgDir,
    encoding: 'utf8',
  }).trim()

  // pnpm pack may output lifecycle script logs before the tarball name.
  // The tarball filename is always the last line of output.
  const lines = output.split('\n')
  const tgzLine = lines.findLast((line) => line.endsWith('.tgz'))

  if (!tgzLine) {
    throw new Error(`No .tgz filename found in pnpm pack output:\n${output}`)
  }

  return tgzLine
}

/**
 * Runs `pnpm pack` on `@sanity/cli` and returns the absolute path to the tarball.
 */
export function packCli(packDestination: string): string {
  return packPackage('@sanity/cli', packDestination)
}

/**
 * Returns the absolute path to a binary inside an install directory,
 * throwing if it does not exist.
 */
export function findBinaryPath(installDir: string, binaryName: string): string {
  const binaryPath = join(installDir, 'node_modules', '.bin', binaryName)
  if (!existsSync(binaryPath)) {
    throw new Error(`${binaryName} binary not found at ${binaryPath} after installing tarball`)
  }
  return binaryPath
}

/**
 * Installs one or more tarballs into a directory and returns
 * the absolute path to the specified binary.
 */
export async function installFromTarball(
  tarballPaths: string | string[],
  installDir: string,
  binaryName: string = 'sanity',
): Promise<string> {
  const paths = Array.isArray(tarballPaths) ? tarballPaths : [tarballPaths]

  for (let attempt = 0; ; attempt++) {
    const registryFlags = attempt === 0 ? [] : ['--prefer-online']
    try {
      execFileSync('npm', ['install', '--prefix', installDir, ...registryFlags, ...paths], {
        encoding: 'utf8',
        stdio: 'pipe',
      })
      break
    } catch (error) {
      const minimumDelay = npmRetryMinimumDelays[attempt]
      if (
        minimumDelay === undefined ||
        !(error instanceof Error) ||
        !('stderr' in error) ||
        typeof error.stderr !== 'string' ||
        !npmMissingVersionError.test(error.stderr)
      ) {
        throw error
      }

      const delay = minimumDelay + Math.floor(Math.random() * (npmRetryJitterMs + 1))
      console.warn(`npm install failed with ETARGET. Retrying in ${(delay / 1000).toFixed(1)}s.`)
      await setTimeout(delay)
    }
  }

  return findBinaryPath(installDir, binaryName)
}
