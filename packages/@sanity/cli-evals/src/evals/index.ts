import {type Sandbox, type SandboxOptions, type Shell} from '../sandbox/index.js'

interface Verification {
  checks: Record<string, boolean>

  evidence?: unknown
}

export interface EvalFixture {
  prompt: string
  verify(): Promise<Verification>

  cwd?: string
  smoke?(shell: Shell): Promise<void>
  token?: string
}

interface EvalCase {
  prepare(options: {blueprints: boolean; sandbox: Sandbox; seed: string}): Promise<EvalFixture>
  rubric: string
}

export interface EvalSuite {
  cases: Record<string, EvalCase>
  name: string

  blueprints?: boolean
  sandbox?: SandboxOptions
}

export interface SelectedCase {
  definition: EvalCase
  name: string
  suite: EvalSuite
}

export function selectCases(
  suites: readonly EvalSuite[],
  suiteName?: string,
  caseName?: string,
): SelectedCase[] {
  const selected = suites
    .filter((suite) => suiteName === undefined || suite.name === suiteName)
    .flatMap((suite) =>
      Object.entries(suite.cases)
        .filter(([name]) => caseName === undefined || name === caseName)
        .map(([name, definition]) => ({definition, name, suite})),
    )
  if (selected.length === 0 && (suiteName !== undefined || caseName !== undefined)) {
    throw new Error('No matching evals. Run with --list to see available cases.')
  }
  if (caseName && selected.length > 1) {
    throw new Error(`Case "${caseName}" appears in multiple suites. Choose one with --suite.`)
  }
  return selected
}
