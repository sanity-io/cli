import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {readEnv} from './readEnv.js'
import {resolveBinaryPath} from './resolveBinaryPath.js'
import {type NonInteractiveResult, spawnProcess} from './spawnProcess.js'
import {type InteractiveSession, spawnPty} from './spawnPty.js'

export function getE2EProjectId(): string {
  return readEnv('SANITY_E2E_PROJECT_ID')
}

export function getE2EDataset(): string {
  return 'production'
}

export function getE2EOrganizationId(): string {
  return readEnv('SANITY_E2E_ORGANIZATION_ID')
}

interface RunCliBaseOptions {
  args?: string[]
  /** Override the binary path. Defaults to E2E_BINARY_PATH (the packed `@sanity/cli`). */
  binaryPath?: string
  cwd?: string
  env?: Record<string, string>
}

export async function runCli(
  options?: RunCliBaseOptions & {interactive?: false},
): Promise<NonInteractiveResult>

export async function runCli(
  options: RunCliBaseOptions & {interactive: true},
): Promise<InteractiveSession>

export async function runCli(
  options: RunCliBaseOptions & {interactive?: boolean} = {},
): Promise<InteractiveSession | NonInteractiveResult> {
  const {args = [], binaryPath, cwd, env = {}, interactive = false} = options
  const resolvedBinaryPath = binaryPath ?? resolveBinaryPath()

  const sharedEnv: Record<string, string> = {
    ...(process.env as Record<string, string>),
    NO_UPDATE_NOTIFIER: '1',
    NODE_ENV: 'production',
    NODE_NO_WARNINGS: '1',
    // Skip the advisory lookup and the funding notice; both add registry round trips
    // to every npm install the CLI runs, and neither is under test.
    npm_config_audit: 'false',
    npm_config_fund: 'false',
    // Temp dirs are outside the workspace, so pnpm won't see the
    // minimumReleaseAgeExclude list from pnpm-workspace.yaml.
    // Disable the check entirely for E2E tests.
    npm_config_minimum_release_age: '0',
    SANITY_AUTH_TOKEN: readEnv('SANITY_E2E_TOKEN'),
    // Prevent the CLI from reading the user's local auth config
    SANITY_CLI_CONFIG_PATH: join(tmpdir(), 'cli-e2e-nonexistent', 'config.json'),
    ...env,
  }

  if (interactive) {
    // Remove CI from env so that isInteractive() returns true for PTY-based interactive tests.
    // GitHub Actions sets CI=true, which causes the CLI to throw NonInteractiveError
    // instead of showing prompts. The key must be deleted (not set to '') because
    // isInteractive() checks 'CI' in process.env (key presence, not value).
    delete sharedEnv.CI

    return spawnPty({
      args: [resolvedBinaryPath, ...args],
      command: 'node',
      cwd,
      env: sharedEnv,
    })
  }

  return spawnProcess({
    args: [resolvedBinaryPath, ...args],
    command: 'node',
    cwd,
    // Default to CI=true like GitHub Actions, so local runs skip editor MCP setup instead of
    // writing to the developer's editor configs. A test can pass its own CI value.
    env: {...sharedEnv, CI: env.CI ?? 'true'},
  })
}
