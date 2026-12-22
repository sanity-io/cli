import {mkdtemp, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {initNextJs} from '../initNextJs.js'
import {type InitOptions} from '../types.js'

const mockInstallNewPackages = vi.hoisted(() => vi.fn())
const mockResolvePackageManager = vi.hoisted(() => vi.fn())
const mockExeca = vi.hoisted(() => vi.fn())

vi.mock('execa', () => ({
  execa: mockExeca,
}))
vi.mock('../resolvePackageManager.js', () => ({
  resolvePackageManager: mockResolvePackageManager,
}))
// Partial mock: the skip message is built from the real `getAddCommand`
vi.mock('../../../util/packageManager/installPackages.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../util/packageManager/installPackages.js')>()),
  installNewPackages: mockInstallNewPackages,
}))

const outputLog = vi.fn()

function initOptions(overrides: Partial<InitOptions> = {}): InitOptions {
  return {
    autoUpdates: true,
    bare: false,
    datasetDefault: false,
    fromCreate: false,
    install: true,
    mcpMode: 'skip',
    // Keeps the run offline and prompt-free: no embedded studio route means no
    // CORS origin calls, and no env append means no .env writes.
    nextjsAppendEnv: false,
    nextjsEmbedStudio: false,
    skillsMode: 'skip',
    template: 'clean',
    typescript: true,
    unattended: true,
    ...overrides,
  }
}

describe('initNextJs', () => {
  let workDir: string

  beforeEach(async () => {
    vi.clearAllMocks()
    mockResolvePackageManager.mockResolvedValue('pnpm')
    mockExeca.mockResolvedValue({exitCode: 0})
    workDir = await mkdtemp(join(tmpdir(), 'init-nextjs-'))
  })

  afterEach(async () => {
    await rm(workDir, {force: true, recursive: true})
  })

  function nextJsArgs(optionOverrides: Partial<InitOptions> = {}) {
    return {
      datasetName: 'production',
      detectedFramework: null,
      envFilename: '.env.local',
      mcpConfigured: [],
      options: initOptions(optionOverrides),
      output: {log: outputLog, warn: vi.fn()} as never,
      projectId: 'abc123',
      trace: {log: vi.fn()} as never,
      workDir,
    }
  }

  test('installs the Sanity packages and next-sanity in one install by default', async () => {
    await initNextJs(nextJsArgs())

    expect(mockInstallNewPackages).toHaveBeenCalledExactlyOnceWith(
      {
        packageManager: 'pnpm',
        packages: [
          '@sanity/vision@7',
          'sanity@7',
          '@sanity/image-url@^2.2.0',
          'styled-components@^6.7.0',
          'next-sanity@^13.5.2',
        ],
      },
      expect.objectContaining({workDir}),
    )
    expect(mockExeca).not.toHaveBeenCalled()
  })

  test('adds @sanity/icons for the blog template', async () => {
    await initNextJs(nextJsArgs({template: 'blog'}))

    expect(mockInstallNewPackages).toHaveBeenCalledWith(
      {
        packageManager: 'pnpm',
        packages: [
          '@sanity/vision@7',
          'sanity@7',
          '@sanity/image-url@^2.2.0',
          'styled-components@^6.7.0',
          '@sanity/icons@^5.4.1',
          'next-sanity@^13.5.2',
        ],
      },
      expect.objectContaining({workDir}),
    )
  })

  test('adds next-sanity with the peers the app lacks in a second install for yarn', async () => {
    mockResolvePackageManager.mockResolvedValue('yarn')
    mockExeca.mockResolvedValue({
      stdout: JSON.stringify([
        {next: '^16.0.0-0', react: '^19.2.3', sanity: '^5.29.0'},
        {
          '@sanity/client': '^7.28.0 || ^8.11.0',
          next: '^16.0.0-0',
          react: '^19.2.3',
          sanity: '^5.29.0 || ^6.0.0 || ^7.0.0-0',
        },
      ]),
    })
    await writeFile(
      join(workDir, 'package.json'),
      JSON.stringify({dependencies: {next: '16.5.1', react: '19.3.1', sanity: '^7.0.0'}}),
    )

    await initNextJs(nextJsArgs())

    expect(mockInstallNewPackages).toHaveBeenNthCalledWith(
      1,
      {
        packageManager: 'yarn',
        packages: [
          '@sanity/vision@7',
          'sanity@7',
          '@sanity/image-url@^2.2.0',
          'styled-components@^6.7.0',
        ],
      },
      expect.objectContaining({workDir}),
    )
    expect(mockInstallNewPackages).toHaveBeenNthCalledWith(
      2,
      {
        packageManager: 'yarn',
        packages: ['next-sanity@^13.5.2', '@sanity/client@^7.28.0 || ^8.11.0'],
      },
      expect.objectContaining({workDir}),
    )
  })

  test.each([
    ['an exact pin below the floor', {react: '19.2.0', 'react-dom': '19.2.0'}, true],
    ['a caret range below the floor', {react: '^19.2.0', 'react-dom': '^19.2.0'}, true],
    ['react-dom alone below the floor', {react: '^19.3.1', 'react-dom': '19.2.4'}, true],
    ['an exact pin at the floor', {react: '19.3.1', 'react-dom': '19.3.1'}, false],
    ['a caret range at the floor', {react: '^19.3.1', 'react-dom': '^19.3.1'}, false],
    ['React 18', {react: '^18.3.1', 'react-dom': '^18.3.1'}, false],
    ['a non-semver specifier', {react: 'latest', 'react-dom': 'latest'}, false],
  ])('raises react within 19.x only when needed: %s', async (_, dependencies, upgrade) => {
    await writeFile(join(workDir, 'package.json'), JSON.stringify({dependencies}))

    await initNextJs(nextJsArgs())

    const [{packages}] = mockInstallNewPackages.mock.calls[0]
    const reactUpgrades = ['react@^19.3.1', 'react-dom@^19.3.1']
    if (upgrade) {
      expect(packages).toEqual(expect.arrayContaining(reactUpgrades))
    } else {
      expect(packages).not.toContain('react@^19.3.1')
      expect(packages).not.toContain('react-dom@^19.3.1')
    }
  })

  test('names the react upgrade in the skip message', async () => {
    await writeFile(
      join(workDir, 'package.json'),
      JSON.stringify({devDependencies: {react: '19.2.0', 'react-dom': '19.2.0'}}),
    )

    await initNextJs(nextJsArgs({install: false}))

    const lines = outputLog.mock.calls.flat().join('\n')
    expect(lines).toContain(
      'Skipped dependency install. Run pnpm add --save-prod @sanity/vision@7 sanity@7 @sanity/image-url@^2.2.0 styled-components@^6.7.0 react@^19.3.1 react-dom@^19.3.1 next-sanity@^13.5.2 to add them.',
    )
  })

  test('skips the install and names every package to add with install: false', async () => {
    await initNextJs(nextJsArgs({install: false}))

    expect(mockInstallNewPackages).not.toHaveBeenCalled()
    expect(mockExeca).not.toHaveBeenCalled()

    // Nothing here is declared in a scaffolded package.json, so the message has
    // to name the packages rather than point at a bare install
    const lines = outputLog.mock.calls.flat().join('\n')
    expect(lines).toContain(
      'Skipped dependency install. Run pnpm add --save-prod @sanity/vision@7 sanity@7 @sanity/image-url@^2.2.0 styled-components@^6.7.0 next-sanity@^13.5.2 to add them.',
    )
  })

  // Package manager resolution follows the run mode alone - skipping the
  // install changes what we do with the answer, not whether we can ask for it
  test('resolves the package manager interactively even when the install is skipped', async () => {
    await initNextJs(nextJsArgs({install: false, unattended: false}))

    expect(mockResolvePackageManager).toHaveBeenCalledWith(
      expect.objectContaining({interactive: true}),
    )
  })

  test('still writes the config files when the install is skipped', async () => {
    await initNextJs(nextJsArgs({install: false}))

    const {existsSync} = await import('node:fs')
    expect(existsSync(join(workDir, 'sanity.cli.ts'))).toBe(true)
    expect(existsSync(join(workDir, 'sanity', 'schemaTypes', 'index.ts'))).toBe(true)
  })
})
