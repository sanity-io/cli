import {CLIError} from '@oclif/core/errors'
import {exitCodes, type Output} from '@sanity/cli-core'
import {describe, expect, test, vi} from 'vitest'

import {type DeploySpec, runDeploy} from '../deployRunner.js'
import {type DeployAppOptions} from '../types.js'

const mockOutput = () =>
  ({
    error: vi.fn(),
    log: vi.fn(),
    logDiagnostic: vi.fn(),
    logJson: vi.fn(),
    warn: vi.fn(),
  }) as unknown as Output

/** The JSON payload the run emitted, which `--json` sends to stdout verbatim. */
const lastJson = <T = unknown>(output: Output): T =>
  vi.mocked(output.logJson).mock.calls.at(-1)![0] as T

const dryRunOptions = (output: Output): DeployAppOptions =>
  ({
    cliConfig: {},
    flags: {'dry-run': true},
    output,
    projectRoot: {directory: '/root', path: '/root/sanity.cli.ts'},
    sourceDir: '/root/dist',
  }) as unknown as DeployAppOptions

describe('runDeploy dry run', () => {
  test('exits with the first failing check exit code, like a real deploy', async () => {
    const output = mockOutput()
    const spec: DeploySpec = {
      listFiles: async () => [],
      run: async (_options, reporter) =>
        reporter.report({exitCode: 2, message: 'boom', status: 'fail'}),
      type: 'studio',
    }

    await runDeploy(dryRunOptions(output), spec)

    expect(output.error).toHaveBeenCalledWith('Deploy blocked by failing checks.', {exit: 2})
  })

  test('a blocked plan lists no files, even when listFiles would return some', async () => {
    const output = mockOutput()
    const listFiles = vi.fn(async () => [{path: 'dist/index.html', size: 10}])
    const spec: DeploySpec = {
      listFiles,
      run: async (_options, reporter) =>
        reporter.report({exitCode: 2, message: 'boom', status: 'fail'}),
      type: 'studio',
    }

    await runDeploy(dryRunOptions(output), spec)

    expect(listFiles).not.toHaveBeenCalled()
    expect(output.log).not.toHaveBeenCalledWith(expect.stringContaining('Files to deploy'))
  })

  test('a deployable dry run renders the plan without erroring', async () => {
    const output = mockOutput()
    const spec: DeploySpec = {
      listFiles: async () => [{path: 'dist/index.html', size: 10}],
      run: async (_options, reporter) => reporter.report({message: 'Project: p1', status: 'pass'}),
      type: 'studio',
    }

    await runDeploy(dryRunOptions(output), spec)

    expect(output.error).not.toHaveBeenCalled()
    expect(output.log).toHaveBeenCalledWith(expect.stringContaining('This studio can be deployed.'))
  })

  test('the JSON plan reports the payload the run collected', async () => {
    const output = mockOutput()
    const spec: DeploySpec = {
      listFiles: async () => [],
      run: async () => ({
        application: null,
        payload: {appId: null, isAutoUpdating: false, type: 'studio' as const, version: '9.9.9'},
      }),
      type: 'studio',
    }

    await runDeploy(
      {...dryRunOptions(output), flags: {'dry-run': true, json: true}} as DeployAppOptions,
      spec,
    )

    expect(lastJson<{payload: {version: string}}>(output).payload.version).toBe('9.9.9')
  })

  test('a blocked --json dry run prints the plan only, never a deploy envelope', async () => {
    const output = mockOutput()
    // A real output.error throws to abort the blocked plan.
    vi.mocked(output.error).mockImplementation(() => {
      throw new CLIError('blocked')
    })
    const spec: DeploySpec = {
      listFiles: async () => [],
      run: async (_options, reporter) =>
        reporter.report({exitCode: 2, message: 'boom', status: 'fail'}),
      type: 'studio',
    }

    await expect(
      runDeploy(
        {...dryRunOptions(output), flags: {'dry-run': true, json: true}} as DeployAppOptions,
        spec,
      ),
    ).rejects.toMatchObject({
      payload: {canDeploy: false},
    })
    expect(output.logJson).not.toHaveBeenCalled()
  })
})

describe('runDeploy real deploy', () => {
  test('emits the deploy result and its warnings as JSON, marked deployed', async () => {
    const output = mockOutput()
    const result = {
      action: 'update' as const,
      application: {id: 'app-1', slug: 'my-studio'},
      payload: {
        appId: 'app-1',
        isAutoUpdating: false,
        title: 'My Studio',
        type: 'studio' as const,
        version: '3.99.0',
      },
      url: 'https://my-studio.sanity.studio',
    }
    const spec: DeploySpec = {
      listFiles: async () => [],
      run: async (_options, reporter) => {
        reporter.report({message: 'Auto-updates are disabled', status: 'warn'})
        return result
      },
      type: 'studio',
    }

    await runDeploy({...dryRunOptions(output), flags: {json: true}} as DeployAppOptions, spec)

    expect(lastJson(output)).toEqual({
      deployed: true,
      notices: [],
      reason: null,
      warnings: ['Auto-updates are disabled'],
      ...result,
    })
  })

  test('a plain deploy emits no workbench-only keys', async () => {
    const output = mockOutput()
    const spec: DeploySpec = {
      listFiles: async () => [],
      run: async () => ({
        application: null,
        payload: {appId: null, isAutoUpdating: false, type: 'studio' as const, version: '3.99.0'},
      }),
      type: 'studio',
    }

    await runDeploy({...dryRunOptions(output), flags: {json: true}} as DeployAppOptions, spec)

    const payload = lastJson<{payload: Record<string, unknown>}>(output)
    for (const key of ['views', 'services', 'config', 'installationId']) {
      expect(payload.payload).not.toHaveProperty(key)
    }
  })

  test('a failed JSON deploy carries its failure envelope and exit status', async () => {
    const output = mockOutput()
    const spec: DeploySpec = {
      listFiles: async () => [],
      run: async () => {
        throw new Error('boom')
      },
      type: 'studio',
    }

    await expect(
      runDeploy({...dryRunOptions(output), flags: {json: true}} as DeployAppOptions, spec),
    ).rejects.toMatchObject({
      oclif: {exit: exitCodes.RUNTIME_ERROR},
      payload: {
        deployed: false,
        error: {message: expect.stringContaining('boom')},
      },
    })
    expect(output.log).not.toHaveBeenCalled()
    expect(output.error).not.toHaveBeenCalled()
  })

  test('without --json a failed deploy stays on stderr, with no envelope', async () => {
    const output = mockOutput()
    const spec: DeploySpec = {
      listFiles: async () => [],
      run: async () => {
        throw new Error('boom')
      },
      type: 'studio',
    }

    await runDeploy({...dryRunOptions(output), flags: {}} as DeployAppOptions, spec)

    expect(output.log).not.toHaveBeenCalled()
    expect(output.error).toHaveBeenCalledWith(expect.stringContaining('boom'), {
      exit: exitCodes.RUNTIME_ERROR,
    })
  })

  test('surfaces the server message on a rejected deploy, not a raw error dump', async () => {
    const output = mockOutput()
    const err = Object.assign(new Error('HTTP 403'), {
      response: {
        body: {message: 'You are not allowed to deploy this application as a singleton'},
        headers: {},
        method: 'POST',
        statusCode: 403,
        statusMessage: null,
        url: 'https://api.sanity.io/vX/applications',
      },
      statusCode: 403,
    })
    const spec: DeploySpec = {
      listFiles: async () => [],
      run: async () => {
        throw err
      },
      type: 'coreApp',
    }

    await runDeploy({...dryRunOptions(output), flags: {}} as DeployAppOptions, spec)

    expect(output.error).toHaveBeenCalledWith(
      'Error deploying application: You are not allowed to deploy this application as a singleton',
      {exit: exitCodes.RUNTIME_ERROR},
    )
  })
})
