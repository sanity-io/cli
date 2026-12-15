import {spawnSync} from 'node:child_process'
import {copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

import {describe, expect, test} from 'vitest'

import {type ReactCompilerConfig} from '../cliConfig.js'

/**
 * `ReactCompilerConfig` unions the options of two OPTIONAL peer dependencies
 * (`babel-plugin-react-compiler` and `oxc-transform-react`). In projects that
 * don't install one of them, its type-only import degrades to `any` instead
 * of erroring (declaration files are exempted by `skipLibCheck`), and an
 * unguarded `any` branch would absorb the whole union — silently turning off
 * type checking of the `reactCompiler` option, even for the compiler that IS
 * installed. Downstream repos worked around that with hand-written module
 * stubs, e.g. sanity-io/ui's `typings/babel-plugin-react-compiler.d.ts`.
 *
 * The `OptionalPeerOptions` guard in `cliConfig.ts` maps a missing peer's
 * options to `unknown` so the branch reduces to just its `transform`
 * discriminator. These tests compile probes against the real `cliConfig.ts`
 * with a module resolver that pretends selected peers are not installed, and
 * assert exactly which probe lines produce diagnostics.
 */

const TYPES_DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const PROBE_FILE = '__reactCompilerConfigProbe__.ts'
const OPTIONAL_PEERS = ['babel-plugin-react-compiler', 'oxc-transform-react'] as const

const require = createRequire(import.meta.url)
const TSC_PATH = path.join(path.dirname(require.resolve('typescript/package.json')), 'bin/tsc')

interface ProbeDiagnostic {
  code: number
  line: number
  message: string
}

/**
 * Type-checks `probeSource` (a virtual sibling of `cliConfig.ts`) against the
 * real `cliConfig.ts`, with imports of the `blockedModules` failing to resolve
 * the way they would in a project that doesn't install them. Returns the
 * diagnostics reported inside the probe file.
 *
 * `./userViteConfig` is always omitted from the temp dir: it drags in vite's
 * large type graph, and `UserViteConfig` is unrelated to `ReactCompilerConfig`.
 */
function compileProbe(blockedModules: string[], probeSource: string): ProbeDiagnostic[] {
  const blocked = new Set(blockedModules)
  const tempDir = mkdtempSync(path.join(tmpdir(), 'cli-config-probe-'))

  try {
    copyFileSync(path.join(TYPES_DIR, 'cliConfig.ts'), path.join(tempDir, 'cliConfig.ts'))
    writeFileSync(path.join(tempDir, PROBE_FILE), probeSource)

    const allowedPeers = OPTIONAL_PEERS.filter((pkg) => !blocked.has(pkg))
    if (allowedPeers.length > 0) {
      const nodeModulesDir = path.join(tempDir, 'node_modules')
      mkdirSync(nodeModulesDir, {recursive: true})
      for (const pkg of allowedPeers) {
        const pkgDir = path.dirname(require.resolve(`${pkg}/package.json`))
        symlinkSync(pkgDir, path.join(nodeModulesDir, pkg), 'junction')
      }
    }

    const tsconfigPath = path.join(tempDir, 'tsconfig.json')
    writeFileSync(
      tsconfigPath,
      JSON.stringify({
        compilerOptions: {
          lib: ['es2023'],
          module: 'preserve',
          moduleResolution: 'bundler',
          noEmit: true,
          skipLibCheck: true,
          strict: true,
          target: 'es2023',
          types: [],
        },
        files: [PROBE_FILE],
      }),
    )

    const result = spawnSync(
      process.execPath,
      [TSC_PATH, '--noEmit', '--pretty', 'false', '-p', tsconfigPath],
      {cwd: tempDir, encoding: 'utf8'},
    )

    if (result.error) {
      throw result.error
    }
    if (result.status === null) {
      throw new Error(`tsc terminated abnormally: ${result.stderr}`)
    }
    if (result.stderr) {
      throw new Error(`tsc stderr: ${result.stderr}`)
    }

    const diagnostics: ProbeDiagnostic[] = []
    let currentDiagnostic: ProbeDiagnostic | undefined

    for (const line of result.stdout.split(/\r?\n/)) {
      if (line.startsWith('  ')) {
        if (currentDiagnostic) {
          currentDiagnostic.message += ` ${line.trim()}`
        }
        continue
      }

      const probeMatch =
        /^__reactCompilerConfigProbe__\.ts\((\d+),\d+\): error TS(\d+): (.*)$/.exec(line)
      if (probeMatch) {
        currentDiagnostic = {
          code: Number(probeMatch[2]),
          line: Number(probeMatch[1]),
          message: probeMatch[3],
        }
        diagnostics.push(currentDiagnostic)
        continue
      }

      const globalMatch = /^error TS(\d+): (.*)$/.exec(line)
      if (globalMatch) {
        currentDiagnostic = {
          code: Number(globalMatch[1]),
          line: -1,
          message: globalMatch[2],
        }
        diagnostics.push(currentDiagnostic)
        continue
      }

      currentDiagnostic = undefined
    }

    return diagnostics
  } finally {
    rmSync(tempDir, {force: true, recursive: true})
  }
}

/** The 1-based lines of `probeSource` carrying a trailing `bad` marker comment. */
function linesMarkedBad(probeSource: string): number[] {
  return probeSource
    .split('\n')
    .flatMap((line, index) => (line.includes('/* bad */') ? [index + 1] : []))
}

function expectDiagnosticsOnMarkedLinesOnly(diagnostics: ProbeDiagnostic[], probeSource: string) {
  expect(
    [...new Set(diagnostics.map(({line}) => line))].toSorted((a, b) => a - b),
    diagnostics.map(({code, line, message}) => `line ${line} TS${code}: ${message}`).join('\n'),
  ).toEqual(linesMarkedBad(probeSource))
}

const COMPILE_TIMEOUT_MS = 30_000

describe('ReactCompilerConfig without babel-plugin-react-compiler installed', () => {
  // The sanity-io/ui apps/studio scenario: only `oxc-transform-react` is
  // installed and `sanity.cli.ts` uses `transform: 'oxc'`.
  const probeSource = `import {type ReactCompilerConfig} from './cliConfig'
export const goodOxc: ReactCompilerConfig = {transform: 'oxc', target: '19'}
export const goodBabelBare: ReactCompilerConfig = {transform: 'babel'}
export const goodEmpty: ReactCompilerConfig = {}
export const badOxcExcess: ReactCompilerConfig = {transform: 'oxc', bogusOption: 123} /* bad */
export const badOxcValue: ReactCompilerConfig = {transform: 'oxc', target: 42} /* bad */
export const badScalar: ReactCompilerConfig = 42 /* bad */
export const badUntypedBabelOption: ReactCompilerConfig = {target: '18'} /* bad */
`

  test(
    'keeps the oxc branch fully type-checked instead of collapsing to any',
    () => {
      const diagnostics = compileProbe(['babel-plugin-react-compiler'], probeSource)

      expectDiagnosticsOnMarkedLinesOnly(diagnostics, probeSource)
      expect(diagnostics).toContainEqual(
        expect.objectContaining({code: 2353, message: expect.stringContaining('bogusOption')}),
      )
    },
    COMPILE_TIMEOUT_MS,
  )
})

describe('ReactCompilerConfig without oxc-transform-react installed', () => {
  // The default setup: the babel transform's plugin is installed, the
  // experimental oxc transform's package is not.
  const probeSource = `import {type ReactCompilerConfig} from './cliConfig'
export const goodBabelImplicit: ReactCompilerConfig = {noEmit: false}
export const goodBabelExplicit: ReactCompilerConfig = {transform: 'babel', logger: null}
export const goodOxcBare: ReactCompilerConfig = {transform: 'oxc'}
export const badBabelExcess: ReactCompilerConfig = {transform: 'babel', bogusOption: 1} /* bad */
export const badBabelValue: ReactCompilerConfig = {noEmit: 42} /* bad */
export const badScalar: ReactCompilerConfig = 42 /* bad */
`

  test(
    'keeps the babel branch fully type-checked instead of collapsing to any',
    () => {
      const diagnostics = compileProbe(['oxc-transform-react'], probeSource)

      expectDiagnosticsOnMarkedLinesOnly(diagnostics, probeSource)
      expect(diagnostics).toContainEqual(
        expect.objectContaining({code: 2353, message: expect.stringContaining('bogusOption')}),
      )
    },
    COMPILE_TIMEOUT_MS,
  )
})

describe('ReactCompilerConfig with neither compiler package installed', () => {
  const probeSource = `import {type ReactCompilerConfig} from './cliConfig'
export const goodEmpty: ReactCompilerConfig = {}
export const goodBabelBare: ReactCompilerConfig = {transform: 'babel'}
export const goodOxcBare: ReactCompilerConfig = {transform: 'oxc'}
export const badTransform: ReactCompilerConfig = {transform: 'nope'} /* bad */
export const badScalar: ReactCompilerConfig = 42 /* bad */
`

  test(
    'still discriminates on the transform field',
    () => {
      const diagnostics = compileProbe(
        ['babel-plugin-react-compiler', 'oxc-transform-react'],
        probeSource,
      )

      expectDiagnosticsOnMarkedLinesOnly(diagnostics, probeSource)
    },
    COMPILE_TIMEOUT_MS,
  )
})

describe('ReactCompilerConfig with both compiler packages installed', () => {
  const probeSource = `import {type ReactCompilerConfig} from './cliConfig'
export const goodBabelImplicit: ReactCompilerConfig = {noEmit: false}
export const goodBabelExplicit: ReactCompilerConfig = {transform: 'babel', logger: null}
export const goodOxc: ReactCompilerConfig = {transform: 'oxc', target: '19'}
export const badBabelExcess: ReactCompilerConfig = {transform: 'babel', bogusOption: 1} /* bad */
export const badBabelValue: ReactCompilerConfig = {noEmit: 42} /* bad */
export const badOxcValue: ReactCompilerConfig = {transform: 'oxc', target: 42} /* bad */
`

  test(
    'passes the options of both peers through unchanged (control for the harness)',
    () => {
      const diagnostics = compileProbe([], probeSource)

      expectDiagnosticsOnMarkedLinesOnly(diagnostics, probeSource)
    },
    COMPILE_TIMEOUT_MS,
  )
})

describe('ReactCompilerConfig static shape (compiled against installed peers)', () => {
  test('accepts typed options for both transforms', () => {
    const babelImplicit = {noEmit: false} satisfies ReactCompilerConfig
    const babelExplicit = {logger: null, transform: 'babel'} satisfies ReactCompilerConfig
    const oxc = {target: '19', transform: 'oxc'} satisfies ReactCompilerConfig

    expect([babelImplicit, babelExplicit, oxc]).toHaveLength(3)
  })

  test('rejects mistyped options for both transforms', () => {
    // @ts-expect-error unknown babel option
    const babelExcess = {bogusOption: 1, transform: 'babel'} satisfies ReactCompilerConfig
    // @ts-expect-error noEmit expects a boolean
    const babelValue = {noEmit: 42} satisfies ReactCompilerConfig
    // @ts-expect-error target expects a supported React version
    const oxcValue = {target: 42, transform: 'oxc'} satisfies ReactCompilerConfig

    expect([babelExcess, babelValue, oxcValue]).toHaveLength(3)
  })
})
