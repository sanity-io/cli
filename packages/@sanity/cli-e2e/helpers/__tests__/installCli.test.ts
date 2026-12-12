import {execFileSync} from 'node:child_process'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout} from 'node:timers/promises'

import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {installFromTarball} from '../installCli.js'

vi.mock(import('node:child_process'), () => ({execFileSync: vi.fn()}))
vi.mock(import('node:fs'), () => ({existsSync: vi.fn()}))
vi.mock(import('node:timers/promises'), () => ({setTimeout: vi.fn()}))

const installDir = 'cli-install'
const cliTarball = 'sanity-cli.tgz'
const missingVersion = Object.assign(new Error('npm install failed'), {
  status: 1,
  stderr:
    'npm error code ETARGET\nnpm error notarget No matching version found for @aws-sdk/core@^3.981.4.\n',
})

describe('installFromTarball', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(existsSync).mockReturnValue(true)
    vi.mocked(setTimeout).mockResolvedValue(undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  test('installs the tarball immediately on success', async () => {
    await expect(installFromTarball(cliTarball, installDir)).resolves.toBe(
      join(installDir, 'node_modules', '.bin', 'sanity'),
    )

    expect(execFileSync).toHaveBeenCalledExactlyOnceWith(
      'npm',
      ['install', '--prefix', installDir, cliTarball],
      expect.any(Object),
    )
    expect(setTimeout).not.toHaveBeenCalled()
  })

  test('rechecks the registry after npm cannot find a version', async () => {
    vi.spyOn(Math, 'random').mockReturnValueOnce(0.5)
    vi.mocked(execFileSync).mockImplementationOnce(() => {
      throw missingVersion
    })
    const tarballs = [cliTarball, 'create-sanity.tgz']

    await expect(installFromTarball(tarballs, installDir, 'create-sanity')).resolves.toBe(
      join(installDir, 'node_modules', '.bin', 'create-sanity'),
    )

    expect(setTimeout).toHaveBeenCalledExactlyOnceWith(35_000)
    expect(execFileSync).toHaveBeenCalledTimes(2)
    expect(execFileSync).toHaveBeenNthCalledWith(
      2,
      'npm',
      ['install', '--prefix', installDir, '--prefer-online', ...tarballs],
      expect.any(Object),
    )
  })

  test('surfaces the last npm error if the version is still missing after both retries', async () => {
    vi.spyOn(Math, 'random')
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(1 - Number.EPSILON)
    const finalError = Object.assign(new Error('final npm install failed'), {
      stderr: missingVersion.stderr,
    })
    vi.mocked(execFileSync)
      .mockImplementationOnce(() => {
        throw missingVersion
      })
      .mockImplementationOnce(() => {
        throw missingVersion
      })
      .mockImplementationOnce(() => {
        throw finalError
      })

    await expect(installFromTarball(cliTarball, installDir)).rejects.toBe(finalError)

    expect(execFileSync).toHaveBeenCalledTimes(3)
    expect(vi.mocked(setTimeout).mock.calls).toEqual([[30_000], [70_000]])
  })

  test.each([
    Object.assign(new Error('npm install failed'), {
      stderr: 'npm error code EACCES\nnpm error path /some/directory/ETARGET\n',
    }),
    new Error('spawnSync npm ENOENT'),
  ])('surfaces other errors without retrying: $message', async (error) => {
    vi.mocked(execFileSync).mockImplementation(() => {
      throw error
    })

    await expect(installFromTarball(cliTarball, installDir)).rejects.toBe(error)

    expect(execFileSync).toHaveBeenCalledTimes(1)
    expect(setTimeout).not.toHaveBeenCalled()
  })
})
