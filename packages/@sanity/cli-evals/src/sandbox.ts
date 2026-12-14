import {spawn} from 'node:child_process'
import {existsSync, realpathSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

import {SandboxManager} from '@anthropic-ai/sandbox-runtime'

const node = realpathSync(process.execPath)
const outputLimit = 8000

export type CommandResult = {code: number; output: string}

export async function openSandbox(workspace: string, toolchain: string, allowedDomains: string[]) {
  if (process.platform !== 'darwin' && process.platform !== 'linux') {
    throw new Error('Local evals require macOS, Linux, or WSL2.')
  }
  const {errors, warnings} = SandboxManager.checkDependencies()
  const blockers = [
    ...errors,
    ...warnings.filter((warning) => warning.startsWith('seccomp not available')),
  ]
  if (blockers.length > 0) throw new Error(blockers.join('\n'))
  const system = [
    '/bin',
    '/usr/bin',
    '/usr/lib',
    '/usr/lib64',
    '/lib',
    '/lib64',
    '/dev/null',
    '/dev/zero',
    '/dev/random',
    '/dev/urandom',
  ]
  if (process.platform === 'darwin') {
    system.push('/System/Library', '/private/etc/ssl/cert.pem', '/private/etc/ssl/openssl.cnf')
  } else {
    const runtime = import.meta.resolve('@anthropic-ai/sandbox-runtime')
    system.push(
      '/etc/ld.so.cache',
      '/etc/passwd',
      '/etc/nsswitch.conf',
      '/etc/ssl/certs',
      '/etc/pki/tls/certs',
      '/etc/pki/ca-trust/extracted/pem',
      fileURLToPath(new URL('../vendor/seccomp', runtime)),
    )
  }
  if (node.startsWith('/opt/homebrew/Cellar/'))
    system.push('/opt/homebrew/Cellar', '/opt/homebrew/opt')
  const policy = {
    filesystem: {
      allowRead: [node, toolchain, workspace, ...system.filter((path) => existsSync(path))],
      allowWrite: [workspace],
      denyRead: ['/'],
      denyWrite: ['/tmp/claude'],
    },
    network: {
      allowedDomains,
      deniedDomains: [],
      strictAllowlist: true,
    },
  }
  try {
    await SandboxManager.initialize(policy)
    // The Linux read deny masks /tmp, where Sandbox Runtime starts its proxy bridge.
    const bridge = SandboxManager.getLinuxHttpSocketPath()
    if (bridge) {
      policy.filesystem.allowRead.push(bridge)
      SandboxManager.updateConfig(policy)
    }
  } catch (error) {
    await SandboxManager.reset()
    throw error
  }
  return () => SandboxManager.reset()
}

export function createShell({
  cwd,
  env,
  signal,
  toolchain,
  workspace,
}: {
  cwd: string
  env: NodeJS.ProcessEnv
  signal: AbortSignal
  toolchain: string
  workspace: string
}) {
  const token = env.SANITY_AUTH_TOKEN
  const execute = async (command: string) => {
    signal.throwIfAborted()
    if (!SandboxManager.isSandboxingEnabled())
      throw new Error('The process sandbox is not initialized.')
    const {
      argv: [executable, ...args],
    } = await SandboxManager.wrapWithSandboxArgv(
      `unset NO_PROXY no_proxy
export HTTP_PROXY="\${HTTP_PROXY/localhost:/127.0.0.1:}"
export HTTPS_PROXY="$HTTP_PROXY" http_proxy="$HTTP_PROXY" https_proxy="$HTTP_PROXY" TMPDIR="$HOME"
${command}`,
      '/bin/bash',
      undefined,
      signal,
    )
    signal.throwIfAborted()
    return new Promise<CommandResult>((resolve, reject) => {
      if (signal.aborted) {
        reject(signal.reason)
        return
      }
      const child = spawn(executable, args, {
        cwd,
        detached: true,
        env: {
          CI: 'true',
          DO_NOT_TRACK: '1',
          ...env,
          HOME: workspace,
          NODE_USE_ENV_PROXY: '1',
          OPENSSL_CONF: '/dev/null',
          PATH: `${join(toolchain, 'bin')}:/usr/bin:/bin`,
          ...(process.platform === 'darwin' ? {SSL_CERT_FILE: '/private/etc/ssl/cert.pem'} : {}),
          TMPDIR: workspace,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      })
      const stop = () => {
        if (!child.pid) return
        try {
          process.kill(-child.pid, 'SIGKILL')
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error
        }
      }
      let output = ''
      const append = (chunk: string) => {
        if (output.length <= outputLimit) output += chunk.slice(0, outputLimit + 1 - output.length)
      }
      child.stdout.setEncoding('utf8').on('data', append)
      child.stderr.setEncoding('utf8').on('data', append)
      const abort = () => {
        stop()
        child.stdout.destroy()
        child.stderr.destroy()
      }
      signal.addEventListener('abort', abort, {once: true})
      child.once('error', (error) => {
        signal.removeEventListener('abort', abort)
        reject(error)
      })
      child.once('exit', stop)
      child.once('close', (code, signalName) => {
        signal.removeEventListener('abort', abort)
        if (signal.aborted) {
          reject(signal.reason)
          return
        }
        const visible =
          output.length > outputLimit
            ? output.slice(0, outputLimit) + '\n[output truncated]'
            : output || (signalName ? `Shell stopped by ${signalName}.` : '')
        resolve({
          code: code ?? 1,
          output: token ? visible.replaceAll(token, '[redacted]') : visible,
        })
      })
    })
  }

  let pending = Promise.resolve()
  return {
    run(command: string) {
      const result = pending.then(() => execute(command))
      pending = result.then(
        () => {},
        () => {},
      )
      return result
    },
    waitForCommands: () => pending,
  }
}

export function runSanity(
  shell: ReturnType<typeof createShell>['run'],
  toolchain: string,
  args: readonly string[],
) {
  const command = [join(toolchain, 'bin', 'sanity'), ...args]
    .map((arg) => "'" + arg.replaceAll("'", String.raw`'\''`) + "'")
    .join(' ')
  return shell(command)
}
