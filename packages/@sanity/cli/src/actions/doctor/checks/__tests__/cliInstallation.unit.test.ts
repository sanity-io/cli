import {mkdtempSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {BLUEPRINT_FILE_NAMES} from '@sanity/blueprints/resolve'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

const mockDetectCliInstallation = vi.hoisted(() => vi.fn())

vi.mock(
  import('../../../../util/packageManager/installationInfo/detectCliInstallation.js'),
  async (importOriginal) => {
    const actual = await importOriginal()
    return {
      ...actual,
      detectCliInstallation: mockDetectCliInstallation,
    }
  },
)

const {cliInstallationCheck} = await import('../cliInstallation.js')

const NO_CONFIG_MESSAGE =
  'No Sanity configuration found in this directory (sanity.config.ts or sanity.cli.ts). Run this command from your project root for full diagnostics.'

describe('cliInstallationCheck.run', () => {
  let cwd: string

  beforeEach(() => {
    cwd = mkdtempSync(join(tmpdir(), 'sanity-doctor-'))
    mockDetectCliInstallation.mockResolvedValue({packages: {sanity: {}}})
  })
  afterEach(() => {
    rmSync(cwd, {force: true, recursive: true})
    vi.clearAllMocks()
  })

  test('returns hint to run from project root if no config file or sanity package is found', async () => {
    mockDetectCliInstallation.mockResolvedValue({issues: [], packages: {}})
    const result = await cliInstallationCheck.run({cwd})

    expect(result.status).toBe('passed')
    expect(result.messages).toEqual([{text: NO_CONFIG_MESSAGE, type: 'info'}])
  })

  test('does not look for config files in parent directories', async () => {
    mockDetectCliInstallation.mockResolvedValue({issues: [], packages: {}})
    writeFileSync(join(cwd, 'sanity.config.ts'), '')
    const result = await cliInstallationCheck.run({cwd: mkdtempSync(join(cwd, 'child-'))})

    expect(result.messages).toEqual([{text: NO_CONFIG_MESSAGE, type: 'info'}])
  })

  test('mentions Blueprint files in the hint when opted in', async () => {
    mockDetectCliInstallation.mockResolvedValue({issues: [], packages: {}})
    const result = await cliInstallationCheck.run({cwd, withBlueprints: true})

    expect(result.messages).toEqual([
      {
        text: expect.stringContaining('sanity.config.ts, sanity.cli.ts, or sanity.blueprint.ts'),
        type: 'info',
      },
    ])
  })

  test.each([
    'sanity.config.ts',
    'sanity.config.tsx',
    'sanity.config.js',
    'sanity.config.jsx',
    'sanity.cli.ts',
    'sanity.cli.js',
  ])('runs diagnostics when %s exists without a sanity package', async (fileName) => {
    mockDetectCliInstallation.mockResolvedValue({issues: [], packages: {}})
    writeFileSync(join(cwd, fileName), '')
    const result = await cliInstallationCheck.run({cwd})

    expect(result.status).toBe('passed')
    expect(result.messages).toEqual([{text: 'No issues found', type: 'success'}])
  })

  test.each(BLUEPRINT_FILE_NAMES)('recognizes %s only when opted in', async (fileName) => {
    mockDetectCliInstallation.mockResolvedValue({issues: [], packages: {}})
    writeFileSync(join(cwd, fileName), '')

    const classic = await cliInstallationCheck.run({cwd})
    const optedIn = await cliInstallationCheck.run({cwd, withBlueprints: true})

    expect(classic.messages).toEqual([{text: NO_CONFIG_MESSAGE, type: 'info'}])
    expect(optedIn.status).toBe('passed')
    expect(optedIn.messages).toEqual([{text: 'No issues found', type: 'success'}])
  })

  test('reports real issues in a Blueprint-only directory', async () => {
    mockDetectCliInstallation.mockResolvedValue({
      issues: [
        {
          message: 'Multiple lockfiles found. This can cause inconsistent installations.',
          packageName: null,
          severity: 'warning',
          suggestion: 'Remove all but one lockfile and use a single package manager.',
          type: 'multiple-lockfiles',
        },
      ],
      packages: {},
    })
    writeFileSync(join(cwd, 'sanity.blueprint.ts'), '')
    const result = await cliInstallationCheck.run({cwd, withBlueprints: true})

    expect(result.status).toBe('warning')
    expect(result.messages).toHaveLength(1)
    expect(result.messages[0].type).toBe('warning')
  })

  test('returns success message with version when no issues found', async () => {
    mockDetectCliInstallation.mockResolvedValue({issues: [], packages: {sanity: {declared: true}}})
    const result = await cliInstallationCheck.run({cwd})

    expect(result.status).toBe('passed')
    // Should have a brief success message, not verbose info dump
    const successMsg = result.messages.find((m) => m.type === 'success')
    expect(successMsg).toBeDefined()
    expect(successMsg?.text).toMatch(/no issues found/i)

    // Should NOT have info-dump messages about workspace type, execution context
    const infoMessages = result.messages.filter((m) => m.type === 'info')
    expect(infoMessages.filter((m) => m.text.startsWith('Workspace:'))).toHaveLength(0)
    expect(infoMessages.filter((m) => m.text.startsWith('Running CLI from:'))).toHaveLength(0)
  })
})
