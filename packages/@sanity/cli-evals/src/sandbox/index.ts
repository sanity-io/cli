import {execFile, execFileSync} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {promisify} from 'node:util'

const exec = promisify(execFile)
const workspace = '/workspace'
const commandLimit = 130_000
const resultLimit = 6000

interface CommandOptions {
  cwd?: string
  token?: string
  user?: 'node' | 'root'
}

export interface SandboxOptions {
  env?: Record<string, string>
  hosts?: string[]
}

export type Shell = (command: string) => Promise<{
  code: number | null
  stderr: string
  stdout: string
}>

export function redact(value: string, secrets: readonly string[]) {
  for (const secret of secrets) {
    if (secret) value = value.replaceAll(secret, '[redacted]')
  }
  return value
}

export function buildEvalImage(packages: string) {
  const image = `sanity-cli-evals:${randomUUID()}`
  execFileSync(
    'docker',
    [
      'build',
      '--file',
      fileURLToPath(new URL('Dockerfile', import.meta.url)),
      '--tag',
      image,
      packages,
    ],
    {stdio: 'inherit', timeout: 12 * 60_000},
  )
  return image
}

export async function startSandbox(
  image: string,
  secrets: readonly string[],
  blueprints: boolean,
  {env = {}, hosts = []}: SandboxOptions = {},
) {
  const container = `sanity-cli-eval-${randomUUID()}`
  await exec(
    'docker',
    [
      'run',
      '--detach',
      '--rm',
      '--name',
      container,
      '--init',
      '--cap-drop=ALL',
      '--cap-add=CHOWN',
      '--cap-add=DAC_OVERRIDE',
      '--security-opt=no-new-privileges',
      '--pids-limit=128',
      ...(blueprints ? ['--env', 'SANITY_CLI_BLUEPRINTS_ENABLED=true'] : []),
      '--network=none',
      ...hosts.flatMap((host) => ['--add-host', `${host}:127.0.0.1`]),
      ...Object.entries(env).flatMap(([key, value]) => ['--env', `${key}=${value}`]),
      image,
      'sleep',
      'infinity',
    ],
    {timeout: 60_000},
  )

  const shell = async (
    args: string[],
    {cwd = workspace, token, user = 'root'}: CommandOptions = {},
  ) => {
    const env = token ? {...process.env, SANITY_AUTH_TOKEN: token} : process.env
    const runnerArgs = [
      'exec',
      '--user',
      user,
      '--workdir',
      cwd,
      '--env',
      `HOME=/${user === 'root' ? 'root' : 'home/node'}`,
    ]
    if (token) runnerArgs.push('--env', 'SANITY_AUTH_TOKEN')
    try {
      const result = await exec('docker', [...runnerArgs, container, ...args], {
        env,
        maxBuffer: 1024 * 1024,
        timeout: commandLimit,
      })
      return {
        code: 0,
        stderr: redact(result.stderr, secrets),
        stdout: redact(result.stdout, secrets),
      }
    } catch (error) {
      const failure = error as NodeJS.ErrnoException & {stderr?: string; stdout?: string}
      if (!failure.stdout && !failure.stderr && typeof failure.code !== 'number') {
        throw new Error(redact(failure.message, secrets), {cause: error})
      }
      return {
        code: typeof failure.code === 'number' ? failure.code : null,
        stderr: redact(failure.stderr ?? '', secrets),
        stdout: redact(failure.stdout ?? '', secrets),
      }
    }
  }

  return {
    async dispose() {
      await exec('docker', ['rm', '--force', container], {timeout: 30_000})
    },
    async run(
      command: string,
      token: string | undefined,
      cwd: string | undefined,
      deadline: number,
    ) {
      const remaining = deadline - performance.now()
      if (remaining <= 0) return {code: 124, stderr: 'Agent deadline reached', stdout: ''}
      const seconds = Math.min(100_000, Math.ceil(remaining)) / 1000
      // Time out inside the container so readback waits for the command to stop.
      const result = await shell(
        ['timeout', '--kill-after=5s', `${seconds}s`, 'bash', '-c', command],
        {cwd, token, user: 'node'},
      )
      return {
        code: result.code,
        stderr: result.stderr.slice(0, resultLimit),
        stdout: result.stdout.slice(0, resultLimit),
      }
    },
    async setup(args: string[], token?: string, cwd = workspace) {
      const result = await shell(['timeout', '--kill-after=5s', '120s', ...args], {cwd, token})
      if (result.code !== 0) {
        throw new Error(
          `Fixture command failed (${result.code ?? 'timeout'}): ${args.slice(0, 3).join(' ')}\n${[result.stdout, result.stderr].filter(Boolean).join('\n')}`,
        )
      }
      return result.stdout
    },
  }
}

export type Sandbox = Awaited<ReturnType<typeof startSandbox>>
