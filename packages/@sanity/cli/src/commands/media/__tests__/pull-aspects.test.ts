import path from 'node:path'

import {ProjectRootNotFoundError} from '@sanity/cli-core'
import {exitCodes} from '@sanity/cli-core/ExitCodes'
import {confirm} from '@sanity/cli-core/ux'
import {convertToSystemPath, createTestToken, mockApi, testCommand} from '@sanity/cli-test'
import {unstable_defineMediaLibrary} from '@sanity/workbench-cli'
import {cleanAll, pendingMocks} from 'nock'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {MEDIA_LIBRARY_API_VERSION} from '../../../services/mediaLibraries.js'
import {type CheckoutStack} from '../../../util/checkoutBlueprint.js'
import {MediaPullAspectsCommand} from '../pull-aspects.js'

const mockFsAccess = vi.hoisted(() => vi.fn())
const mockFsMkdir = vi.hoisted(() => vi.fn())
const mockFsReadFile = vi.hoisted(() => vi.fn())
const mockFsWriteFile = vi.hoisted(() => vi.fn())
const mockPromptForMediaLibrary = vi.hoisted(() => vi.fn())
const mockGetCheckoutBlueprint = vi.hoisted(() => vi.fn<() => CheckoutStack | undefined>())

vi.mock('node:fs/promises', () => ({
  access: mockFsAccess,
  mkdir: mockFsMkdir,
  readFile: mockFsReadFile,
  writeFile: mockFsWriteFile,
}))
vi.mock('../../../prompts/promptForMediaLibrary.js', () => ({
  promptForMediaLibrary: mockPromptForMediaLibrary,
}))
vi.mock('../../../util/checkoutBlueprint.js', () => ({
  getCheckoutBlueprint: mockGetCheckoutBlueprint,
  hasBlueprintConfig: () => true,
}))
vi.mock('@sanity/cli-core/ux', async () => {
  const actual = await vi.importActual<typeof import('@sanity/cli-core/ux')>('@sanity/cli-core/ux')
  return {
    ...actual,
    confirm: vi.fn(),
  }
})

const mockConfirm = vi.mocked(confirm)

/** The sanity.cli.ts the registration flow reads and rewrites. */
const SCAFFOLDED_CLI_CONFIG = `import {defineCliConfig, unstable_defineMediaLibrary} from 'sanity/cli'

export default defineCliConfig({
  app: unstable_defineMediaLibrary({
    organizationId: 'test-org-id',
    fields: [
      {name: 'existing', src: './src/fields/existing.ts', title: 'Existing'},
    ],
  }),
})
`

const defaultMocks = {
  cliConfig: {
    app: unstable_defineMediaLibrary({
      fields: [],
      organizationId: 'test-org-id',
    }),
  },
  isInteractive: true,
  projectRoot: {
    directory: convertToSystemPath('/test/project'),
    path: convertToSystemPath('/test/project/sanity.cli.ts'),
    root: convertToSystemPath('/test/project'),
    type: 'studio' as const,
  },
  token: 'test-token',
}

function mockLibraryList(
  libraries: Array<{id: string; status?: string}>,
  organizationId = 'test-org-id',
) {
  mockApi({
    apiVersion: MEDIA_LIBRARY_API_VERSION,
    method: 'get',
    query: {organizationId},
    uri: '/media-libraries',
  }).reply(200, {
    data: libraries.map((library) => ({
      id: library.id,
      organizationId,
      status: library.status ?? 'active',
    })),
  })
}

// The production read pages on an `_id` cursor and only stops on an empty
// page, so a non-empty result is always followed by one more request.
function mockAspectQueryPages(libraryId: string, pages: unknown[][], capture?: unknown[]) {
  for (const page of pages) {
    mockApi({
      apiVersion: MEDIA_LIBRARY_API_VERSION,
      method: 'post',
      query: {perspective: 'published'},
      uri: `/media-libraries/${libraryId}/query`,
    }).reply(200, (_uri, body) => {
      capture?.push(body)
      return {result: page}
    })
  }
}

function mockAspectQuery(libraryId: string, documents: unknown[], capture?: unknown[]) {
  mockAspectQueryPages(libraryId, documents.length > 0 ? [documents, []] : [[]], capture)
}

describe('#media:pull-aspects', () => {
  beforeEach(() => {
    // Default: the registration prompt is turned down, so pre-existing tests
    // keep exercising the print-the-entries path.
    mockConfirm.mockResolvedValue(false)
    mockFsReadFile.mockResolvedValue(SCAFFOLDED_CLI_CONFIG)
  })

  afterEach(() => {
    vi.clearAllMocks()
    mockGetCheckoutBlueprint.mockReset()
    const pending = pendingMocks()
    cleanAll()
    expect(pending, 'pending mocks').toEqual([])
  })

  const orgLink: CheckoutStack = {
    directory: '/test/project',
    scopeId: 'test-org-id',
    scopeType: 'organization',
    stackId: 'ST-org',
  }
  const projectLink: CheckoutStack = {
    directory: '/test/project',
    scopeId: 'proj-from-link',
    scopeType: 'project',
    stackId: 'ST-project',
  }

  test.each([
    {args: ['--blueprints'], link: orgLink, organizationId: 'test-org-id'},
    {args: ['--blueprints'], link: projectLink, organizationId: 'test-org-id'},
    {args: ['--blueprints'], link: undefined, organizationId: 'test-org-id'},
    {args: ['--no-blueprints'], link: orgLink, organizationId: 'test-org-id'},
    {
      args: ['--blueprints', '--organization', 'org-from-flag'],
      link: {...orgLink, scopeId: 'another-org'},
      organizationId: 'org-from-flag',
    },
  ])(
    'selects $organizationId from $args and the workspace',
    async ({args, link, organizationId}) => {
      mockGetCheckoutBlueprint.mockReturnValueOnce(link)
      mockLibraryList([{id: 'ml-test'}], organizationId)
      mockAspectQuery('ml-test', [])

      const {error, stdout} = await testCommand(MediaPullAspectsCommand, args, {
        mocks: defaultMocks,
      })

      expect(error).toBeUndefined()
      expect(stdout).toContain('Media library ml-test has no stored aspects')
    },
  )

  test('errors when run outside a project directory', async () => {
    const {error} = await testCommand(MediaPullAspectsCommand, [], {
      mocks: {
        cliConfigError: new ProjectRootNotFoundError('No project root found'),
        isInteractive: true,
        token: 'test-token',
      },
    })

    expect(error?.message).toContain('must be run inside a Media Library config app')
    expect(error?.oclif?.exit).toBe(exitCodes.RUNTIME_ERROR)
  })

  test('requires an explicit organization when the Stack and config target different organizations', async () => {
    mockGetCheckoutBlueprint.mockReturnValueOnce({...orgLink, scopeId: 'another-org'})

    const {error} = await testCommand(MediaPullAspectsCommand, ['--blueprints'], {
      mocks: defaultMocks,
    })

    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    expect(error?.message).toContain('target different organizations')
    expect(error?.message).toContain('--organization')
  })

  test('errors when the project is not a Media Library config app', async () => {
    const {error} = await testCommand(MediaPullAspectsCommand, [], {
      mocks: {...defaultMocks, cliConfig: {api: {projectId: 'some-project'}}},
    })

    expect(error?.message).toContain('must be run inside a Media Library config app')
    expect(error?.message).toContain('sanity init --template media-library-config')
  })

  test('generates field modules and prints the sanity.cli.ts entries', async () => {
    createTestToken('test-token')
    mockLibraryList([{id: 'test-library-id'}])
    const queryBodies: unknown[] = []
    mockAspectQuery(
      'test-library-id',
      [
        {
          _id: 'caption',
          _type: 'sanity.asset.aspect',
          definition: {name: 'caption', title: 'Caption', type: 'string'},
        },
        {
          _id: 'credit',
          _type: 'sanity.asset.aspect',
          definition: {name: 'credit', title: 'Credit', type: 'string'},
          public: true,
        },
      ],
      queryBodies,
    )
    mockFsAccess.mockRejectedValue(new Error('ENOENT'))
    mockFsMkdir.mockResolvedValue(undefined)
    mockFsWriteFile.mockResolvedValue(undefined)

    const {stdout} = await testCommand(MediaPullAspectsCommand, [], {mocks: defaultMocks})

    // The GROQ that selects what gets pulled, asserted so a filter change
    // cannot slip past these tests unnoticed. The second request's cursor must
    // advance past the last document of the first page — a frozen cursor would
    // still satisfy single-page tests because the mock queue answers by order.
    expect(queryBodies).toEqual([
      {
        params: {lastId: '', type: 'sanity.asset.aspect'},
        query: '*[_type == $type && _id > $lastId] | order(_id) [0...1000]',
      },
      {
        params: {lastId: 'credit', type: 'sanity.asset.aspect'},
        query: '*[_type == $type && _id > $lastId] | order(_id) [0...1000]',
      },
    ])

    expect(mockFsWriteFile).toHaveBeenCalledTimes(2)
    expect(mockFsWriteFile).toHaveBeenCalledWith(
      convertToSystemPath('/test/project/src/fields/caption.tsx'),
      expect.stringContaining(`export default defineField({`),
    )
    expect(stdout).toContain('Generated 2 field modules')
    expect(stdout).toContain(
      `{name: 'caption', src: './src/fields/caption.tsx', title: 'Caption'},`,
    )
    expect(stdout).toContain(
      `{name: 'credit', src: './src/fields/credit.tsx', title: 'Credit', public: true},`,
    )
    expect(stdout).toContain('the config app owns these definitions')
    expect(stdout).toContain('not declared in sanity.cli.ts are deleted on deploy')
  })

  test('aggregates aspects across query pages — a capped response must not drop documents', async () => {
    createTestToken('test-token')
    mockLibraryList([{id: 'test-library-id'}])
    mockAspectQueryPages('test-library-id', [
      [
        {
          _id: 'caption',
          _type: 'sanity.asset.aspect',
          definition: {name: 'caption', title: 'Caption', type: 'string'},
        },
      ],
      [
        {
          _id: 'credit',
          _type: 'sanity.asset.aspect',
          definition: {name: 'credit', title: 'Credit', type: 'string'},
        },
      ],
      [],
    ])
    mockFsAccess.mockRejectedValue(new Error('ENOENT'))
    mockFsMkdir.mockResolvedValue(undefined)
    mockFsWriteFile.mockResolvedValue(undefined)

    const {stdout} = await testCommand(MediaPullAspectsCommand, [], {mocks: defaultMocks})

    expect(mockFsWriteFile).toHaveBeenCalledTimes(2)
    expect(stdout).toContain('Generated 2 field modules')
  })

  test('skips fields already declared in the config and existing files', async () => {
    createTestToken('test-token')
    mockLibraryList([{id: 'test-library-id'}])
    mockAspectQuery('test-library-id', [
      {
        _id: 'caption',
        _type: 'sanity.asset.aspect',
        definition: {name: 'caption', title: 'Caption', type: 'string'},
      },
      {
        _id: 'notes',
        _type: 'sanity.asset.aspect',
        definition: {name: 'notes', title: 'Notes', type: 'text'},
      },
    ])
    // Every path exists on disk.
    mockFsAccess.mockResolvedValue(undefined)

    const {stderr, stdout} = await testCommand(MediaPullAspectsCommand, [], {
      mocks: {
        ...defaultMocks,
        cliConfig: {
          app: unstable_defineMediaLibrary({
            fields: [{name: 'caption', src: './src/fields/caption.tsx', title: 'Caption'}],
            organizationId: 'test-org-id',
          }),
        },
      },
    })

    expect(mockFsWriteFile).not.toHaveBeenCalled()
    expect(stderr).toContain('Skipped 2 aspects')
    expect(stderr).toContain('Already declared in sanity.cli.ts')
    expect(stderr).toContain('A file already exists')
    expect(stdout).toContain('No field modules generated.')
  })

  test('a module already on disk but missing from the config is still offered for registration', async () => {
    // Pull once, decline the prompt, run again: the file exists, so nothing is
    // written — but the field is still undeclared, and deploy deletes
    // undeclared stored aspects. The re-run must offer the entry again.
    createTestToken('test-token')
    mockLibraryList([{id: 'test-library-id'}])
    mockAspectQuery('test-library-id', [
      {
        _id: 'notes',
        _type: 'sanity.asset.aspect',
        definition: {name: 'notes', title: 'Notes', type: 'text'},
      },
    ])
    // The module exists on disk (every path resolves).
    mockFsAccess.mockResolvedValue(undefined)
    mockConfirm.mockResolvedValue(true)

    const {stderr, stdout} = await testCommand(MediaPullAspectsCommand, [], {mocks: defaultMocks})

    // The module file is not rewritten — only sanity.cli.ts is.
    expect(mockFsWriteFile).toHaveBeenCalledTimes(1)
    expect(mockFsWriteFile).toHaveBeenCalledWith(
      convertToSystemPath('/test/project/sanity.cli.ts'),
      expect.stringContaining(`{name: 'notes', src: './src/fields/notes.tsx', title: 'Notes'},`),
    )
    expect(stderr).toContain('A file already exists')
    expect(stdout).toContain('Declared 1 field in sanity.cli.ts')
  })

  test('declining the offer for an existing undeclared module still prints its entry and the deletion warning', async () => {
    createTestToken('test-token')
    mockLibraryList([{id: 'test-library-id'}])
    mockAspectQuery('test-library-id', [
      {
        _id: 'notes',
        _type: 'sanity.asset.aspect',
        definition: {name: 'notes', title: 'Notes', type: 'text'},
      },
    ])
    mockFsAccess.mockResolvedValue(undefined)
    // beforeEach declines the prompt.

    const {stdout} = await testCommand(MediaPullAspectsCommand, [], {mocks: defaultMocks})

    expect(mockFsWriteFile).not.toHaveBeenCalled()
    expect(stdout).toContain('No field modules generated.')
    expect(stdout).toContain(`{name: 'notes', src: './src/fields/notes.tsx', title: 'Notes'},`)
    expect(stdout).toContain('not declared in sanity.cli.ts are deleted on deploy')
  })

  test('generates one module when two stored docs resolve to the same name — the doc whose _id matches wins', async () => {
    createTestToken('test-token')
    mockLibraryList([{id: 'test-library-id'}])
    mockAspectQuery('test-library-id', [
      // Ordered by _id: the stale legacy doc comes first, and must still lose.
      {
        _id: 'aLegacyCaption',
        _type: 'sanity.asset.aspect',
        definition: {name: 'caption', title: 'Legacy Caption', type: 'string'},
      },
      {
        _id: 'caption',
        _type: 'sanity.asset.aspect',
        definition: {name: 'caption', title: 'Caption', type: 'string'},
      },
    ])
    mockFsAccess.mockRejectedValue(new Error('ENOENT'))
    mockFsMkdir.mockResolvedValue(undefined)
    mockFsWriteFile.mockResolvedValue(undefined)

    const {stderr, stdout} = await testCommand(MediaPullAspectsCommand, [], {mocks: defaultMocks})

    expect(mockFsWriteFile).toHaveBeenCalledTimes(1)
    expect(mockFsWriteFile).toHaveBeenCalledWith(
      convertToSystemPath('/test/project/src/fields/caption.tsx'),
      expect.stringContaining(`title: 'Caption'`),
    )
    expect(stdout).toContain('Generated 1 field module')
    expect(stderr).toContain('aLegacyCaption')
    expect(stderr).toContain('Also defines "caption" — generated from "caption" instead')
  })

  test('detects an existing plain .ts module for the same field, not just .tsx', async () => {
    createTestToken('test-token')
    mockLibraryList([{id: 'test-library-id'}])
    mockAspectQuery('test-library-id', [
      {
        _id: 'caption',
        _type: 'sanity.asset.aspect',
        definition: {name: 'caption', title: 'Caption', type: 'string'},
      },
    ])
    // Only a hand-written plain .ts module exists on disk (`.tsx` does not
    // end with `.ts`, so the generated default path is reported missing).
    mockFsAccess.mockImplementation((filePath: string) =>
      String(filePath).endsWith('.ts') ? Promise.resolve() : Promise.reject(new Error('ENOENT')),
    )

    const {stderr, stdout} = await testCommand(MediaPullAspectsCommand, [], {mocks: defaultMocks})

    expect(mockFsWriteFile).not.toHaveBeenCalled()
    expect(stderr).toContain(`A file already exists at ${path.join('src', 'fields', 'caption.ts')}`)
    expect(stdout).toContain('No field modules generated.')
  })

  test('with --overwrite, a declared field is rewritten at its declared src path', async () => {
    createTestToken('test-token')
    mockLibraryList([{id: 'test-library-id'}])
    mockAspectQuery('test-library-id', [
      {
        _id: 'notes',
        _type: 'sanity.asset.aspect',
        definition: {name: 'notes', title: 'Notes', type: 'text'},
      },
    ])
    mockFsAccess.mockRejectedValue(new Error('ENOENT'))
    mockFsMkdir.mockResolvedValue(undefined)
    mockFsWriteFile.mockResolvedValue(undefined)

    const {stdout} = await testCommand(MediaPullAspectsCommand, ['--overwrite'], {
      mocks: {
        ...defaultMocks,
        cliConfig: {
          app: unstable_defineMediaLibrary({
            // The declared module lives outside --out-dir and is .tsx; the
            // overwrite must replace it there — not orphan a new
            // src/fields/notes.tsx that deploy would never evaluate.
            fields: [{name: 'notes', src: './aspects/notes.tsx', title: 'Notes'}],
            organizationId: 'test-org-id',
          }),
        },
      },
    })

    expect(mockFsWriteFile).toHaveBeenCalledTimes(1)
    expect(mockFsWriteFile).toHaveBeenCalledWith(
      convertToSystemPath('/test/project/aspects/notes.tsx'),
      expect.stringContaining(`export default defineField({`),
    )
    expect(stdout).toContain('Generated 1 field module')
    expect(stdout).toContain(path.join('aspects', 'notes.tsx'))
    // Already declared, so no "add this to sanity.cli.ts" suggestion.
    expect(stdout).not.toContain(`{name: 'notes'`)
  })

  test('with --overwrite, an extensionless declared src resolves to the module file on disk', async () => {
    createTestToken('test-token')
    mockLibraryList([{id: 'test-library-id'}])
    mockAspectQuery('test-library-id', [
      {
        _id: 'notes',
        _type: 'sanity.asset.aspect',
        definition: {name: 'notes', title: 'Notes', type: 'text'},
      },
    ])
    // The declared `./aspects/notes` exists on disk as notes.tsx only.
    mockFsAccess.mockImplementation((filePath: string) =>
      String(filePath).endsWith(`${path.sep}notes.tsx`) || String(filePath).endsWith('/notes.tsx')
        ? Promise.resolve()
        : Promise.reject(new Error('ENOENT')),
    )
    mockFsMkdir.mockResolvedValue(undefined)
    mockFsWriteFile.mockResolvedValue(undefined)

    await testCommand(MediaPullAspectsCommand, ['--overwrite'], {
      mocks: {
        ...defaultMocks,
        cliConfig: {
          app: unstable_defineMediaLibrary({
            // Extensionless src is valid for the bundler and jiti; writing it
            // literally would create a file named `notes` next to notes.tsx.
            fields: [{name: 'notes', src: './aspects/notes', title: 'Notes'}],
            organizationId: 'test-org-id',
          }),
        },
      },
    })

    expect(mockFsWriteFile).toHaveBeenCalledTimes(1)
    expect(mockFsWriteFile).toHaveBeenCalledWith(
      convertToSystemPath('/test/project/aspects/notes.tsx'),
      expect.stringContaining(`export default defineField({`),
    )
  })

  test('with --overwrite, an undeclared field replaces the existing .ts file it found', async () => {
    createTestToken('test-token')
    mockLibraryList([{id: 'test-library-id'}])
    mockAspectQuery('test-library-id', [
      {
        _id: 'caption',
        _type: 'sanity.asset.aspect',
        definition: {name: 'caption', title: 'Caption', type: 'string'},
      },
    ])
    // Only a hand-written plain .ts module exists on disk — the overwrite must
    // replace it, not orphan it next to a freshly generated .tsx default.
    mockFsAccess.mockImplementation((filePath: string) =>
      String(filePath).endsWith('.ts') ? Promise.resolve() : Promise.reject(new Error('ENOENT')),
    )
    mockFsMkdir.mockResolvedValue(undefined)
    mockFsWriteFile.mockResolvedValue(undefined)

    const {stdout} = await testCommand(MediaPullAspectsCommand, ['--overwrite'], {
      mocks: defaultMocks,
    })

    expect(mockFsWriteFile).toHaveBeenCalledTimes(1)
    expect(mockFsWriteFile).toHaveBeenCalledWith(
      convertToSystemPath('/test/project/src/fields/caption.ts'),
      expect.stringContaining(`export default defineField({`),
    )
    // The suggested config entry points at the file that was written.
    expect(stdout).toContain(`{name: 'caption', src: './src/fields/caption.ts', title: 'Caption'},`)
  })

  test('exits with the SIGINT code when the library prompt is cancelled', async () => {
    createTestToken('test-token')
    mockLibraryList([{id: 'library-one'}, {id: 'library-two'}])
    mockPromptForMediaLibrary.mockRejectedValue(
      Object.assign(new Error('SIGINT'), {name: 'ExitPromptError'}),
    )

    const {error, stderr} = await testCommand(MediaPullAspectsCommand, [], {mocks: defaultMocks})

    expect(mockPromptForMediaLibrary).toHaveBeenCalledTimes(1)
    expect(error?.oclif?.exit).toBe(exitCodes.SIGINT)
    expect(stderr).toContain('Aborted by user')
    // The catch-all must not rebrand the cancellation as a pull failure.
    expect(stderr).not.toContain('Failed to pull aspects')
  })

  test('rejects a --media-library-id that is not an active library of the organization', async () => {
    createTestToken('test-token')
    mockLibraryList([{id: 'other-library'}])

    const {error} = await testCommand(
      MediaPullAspectsCommand,
      ['--media-library-id', 'wrong-library'],
      {mocks: defaultMocks},
    )

    expect(error?.message).toContain('wrong-library is not an active library')
    expect(error?.message).toContain('other-library')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
  })

  test('requires --media-library-id unattended when several libraries are active', async () => {
    createTestToken('test-token')
    mockLibraryList([{id: 'library-one'}, {id: 'library-two'}])

    const {error} = await testCommand(MediaPullAspectsCommand, [], {
      mocks: {...defaultMocks, isInteractive: false},
    })

    expect(error?.message).toContain('2 active media libraries')
    expect(error?.message).toContain('--media-library-id')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
  })

  test('rejects an --out-dir that escapes the project root', async () => {
    const {error} = await testCommand(MediaPullAspectsCommand, ['--out-dir', '../outside'], {
      mocks: defaultMocks,
    })

    expect(error?.message).toContain('--out-dir must stay inside the project root')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
  })

  test('rejects --out-dir .. (the project root parent itself)', async () => {
    const {error} = await testCommand(MediaPullAspectsCommand, ['--out-dir', '..'], {
      mocks: defaultMocks,
    })

    expect(error?.message).toContain('--out-dir must stay inside the project root')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
  })

  test('accepts a directory that merely starts with .. (e.g. ..foo)', async () => {
    createTestToken('test-token')
    mockLibraryList([{id: 'test-library-id'}])
    mockAspectQuery('test-library-id', [
      {
        _id: 'caption',
        _type: 'sanity.asset.aspect',
        definition: {name: 'caption', title: 'Caption', type: 'string'},
      },
    ])
    mockFsAccess.mockRejectedValue(new Error('ENOENT'))
    mockFsMkdir.mockResolvedValue(undefined)
    mockFsWriteFile.mockResolvedValue(undefined)

    const {error} = await testCommand(MediaPullAspectsCommand, ['--out-dir', '..foo'], {
      mocks: defaultMocks,
    })

    expect(error).toBeUndefined()
    expect(mockFsWriteFile).toHaveBeenCalledWith(
      convertToSystemPath('/test/project/..foo/caption.tsx'),
      expect.stringContaining('export default defineField({'),
    )
  })

  test('an absolute --out-dir inside the root prints clean relative src entries', async () => {
    createTestToken('test-token')
    mockLibraryList([{id: 'test-library-id'}])
    mockAspectQuery('test-library-id', [
      {
        _id: 'caption',
        _type: 'sanity.asset.aspect',
        definition: {name: 'caption', title: 'Caption', type: 'string'},
      },
    ])
    mockFsAccess.mockRejectedValue(new Error('ENOENT'))
    mockFsMkdir.mockResolvedValue(undefined)
    mockFsWriteFile.mockResolvedValue(undefined)

    const {stdout} = await testCommand(
      MediaPullAspectsCommand,
      ['--out-dir', convertToSystemPath('/test/project/custom')],
      {mocks: defaultMocks},
    )

    // The report derives entries from the root-relative path, not the raw flag.
    expect(stdout).toContain(`{name: 'caption', src: './custom/caption.tsx', title: 'Caption'},`)
    expect(stdout).not.toContain(`src: './/`)
  })

  test('redacts the local --out-dir path from telemetry', () => {
    expect(MediaPullAspectsCommand.telemetry.redactedFlags).toEqual([
      {canonical: '--out-dir', flags: ['--out-dir']},
    ])
  })

  test('declares the generated fields in sanity.cli.ts when the prompt is accepted', async () => {
    createTestToken('test-token')
    mockLibraryList([{id: 'test-library-id'}])
    mockAspectQuery('test-library-id', [
      {
        _id: 'caption',
        _type: 'sanity.asset.aspect',
        definition: {name: 'caption', title: 'Caption', type: 'string'},
      },
    ])
    mockFsAccess.mockRejectedValue(new Error('ENOENT'))
    mockFsMkdir.mockResolvedValue(undefined)
    mockFsWriteFile.mockResolvedValue(undefined)
    mockConfirm.mockResolvedValue(true)

    const {stderr, stdout} = await testCommand(MediaPullAspectsCommand, [], {mocks: defaultMocks})

    expect(mockConfirm).toHaveBeenCalledWith({
      default: true,
      message: 'Declare the 1 pulled field in sanity.cli.ts?',
    })
    expect(mockFsReadFile).toHaveBeenCalledWith(
      convertToSystemPath('/test/project/sanity.cli.ts'),
      'utf8',
    )
    // One write for the module, one for the updated config.
    expect(mockFsWriteFile).toHaveBeenCalledTimes(2)
    expect(mockFsWriteFile).toHaveBeenCalledWith(
      convertToSystemPath('/test/project/sanity.cli.ts'),
      expect.stringContaining(
        `{name: 'existing', src: './src/fields/existing.ts', title: 'Existing'},\n      {name: 'caption', src: './src/fields/caption.tsx', title: 'Caption'},`,
      ),
    )
    expect(stdout).toContain('Declared 1 field in sanity.cli.ts')
    expect(stdout).not.toContain('Add the generated')
    expect(stderr).not.toContain('deletes the stored definition')
  })

  test('--update-config declares the fields without prompting, even unattended', async () => {
    createTestToken('test-token')
    mockLibraryList([{id: 'test-library-id'}])
    mockAspectQuery('test-library-id', [
      {
        _id: 'caption',
        _type: 'sanity.asset.aspect',
        definition: {name: 'caption', title: 'Caption', type: 'string'},
      },
    ])
    mockFsAccess.mockRejectedValue(new Error('ENOENT'))
    mockFsMkdir.mockResolvedValue(undefined)
    mockFsWriteFile.mockResolvedValue(undefined)

    const {stdout} = await testCommand(MediaPullAspectsCommand, ['--update-config'], {
      mocks: {...defaultMocks, isInteractive: false},
    })

    expect(mockConfirm).not.toHaveBeenCalled()
    expect(mockFsWriteFile).toHaveBeenCalledWith(
      convertToSystemPath('/test/project/sanity.cli.ts'),
      expect.stringContaining(
        `{name: 'caption', src: './src/fields/caption.tsx', title: 'Caption'},`,
      ),
    )
    expect(stdout).toContain('Declared 1 field in sanity.cli.ts')
  })

  test('--no-update-config skips the prompt and prints the entries with a deletion warning', async () => {
    createTestToken('test-token')
    mockLibraryList([{id: 'test-library-id'}])
    mockAspectQuery('test-library-id', [
      {
        _id: 'caption',
        _type: 'sanity.asset.aspect',
        definition: {name: 'caption', title: 'Caption', type: 'string'},
      },
    ])
    mockFsAccess.mockRejectedValue(new Error('ENOENT'))
    mockFsMkdir.mockResolvedValue(undefined)
    mockFsWriteFile.mockResolvedValue(undefined)

    const {stderr, stdout} = await testCommand(MediaPullAspectsCommand, ['--no-update-config'], {
      mocks: defaultMocks,
    })

    expect(mockConfirm).not.toHaveBeenCalled()
    expect(mockFsReadFile).not.toHaveBeenCalled()
    expect(mockFsWriteFile).toHaveBeenCalledTimes(1)
    expect(stdout).toContain(
      `{name: 'caption', src: './src/fields/caption.tsx', title: 'Caption'},`,
    )
    expect(stderr).toContain('deletes the stored definition')
  })

  test('unattended runs without --update-config leave the config alone', async () => {
    createTestToken('test-token')
    mockLibraryList([{id: 'test-library-id'}])
    mockAspectQuery('test-library-id', [
      {
        _id: 'caption',
        _type: 'sanity.asset.aspect',
        definition: {name: 'caption', title: 'Caption', type: 'string'},
      },
    ])
    mockFsAccess.mockRejectedValue(new Error('ENOENT'))
    mockFsMkdir.mockResolvedValue(undefined)
    mockFsWriteFile.mockResolvedValue(undefined)

    const {stderr, stdout} = await testCommand(MediaPullAspectsCommand, [], {
      mocks: {...defaultMocks, isInteractive: false},
    })

    expect(mockConfirm).not.toHaveBeenCalled()
    expect(mockFsWriteFile).toHaveBeenCalledTimes(1)
    expect(stdout).toContain(
      `{name: 'caption', src: './src/fields/caption.tsx', title: 'Caption'},`,
    )
    expect(stderr).toContain('deletes the stored definition')
  })

  test('falls back to printing the entries when sanity.cli.ts cannot be edited safely', async () => {
    createTestToken('test-token')
    mockLibraryList([{id: 'test-library-id'}])
    mockAspectQuery('test-library-id', [
      {
        _id: 'caption',
        _type: 'sanity.asset.aspect',
        definition: {name: 'caption', title: 'Caption', type: 'string'},
      },
    ])
    mockFsAccess.mockRejectedValue(new Error('ENOENT'))
    mockFsMkdir.mockResolvedValue(undefined)
    mockFsWriteFile.mockResolvedValue(undefined)
    mockConfirm.mockResolvedValue(true)
    // The config object lives behind a variable the editor refuses to chase.
    mockFsReadFile.mockResolvedValue(
      `import {defineCliConfig, unstable_defineMediaLibrary} from 'sanity/cli'\n\n` +
        `export default defineCliConfig({app: unstable_defineMediaLibrary(mediaLibraryOptions)})\n`,
    )

    const {stderr, stdout} = await testCommand(MediaPullAspectsCommand, [], {mocks: defaultMocks})

    // Only the module write — the config is left untouched.
    expect(mockFsWriteFile).toHaveBeenCalledTimes(1)
    expect(stderr).toContain('Could not update sanity.cli.ts automatically')
    expect(stderr).toContain('is not an object literal')
    expect(stdout).toContain(
      `{name: 'caption', src: './src/fields/caption.tsx', title: 'Caption'},`,
    )
    expect(stderr).toContain('deletes the stored definition')
  })

  test('exits with the SIGINT code when the registration prompt is cancelled', async () => {
    createTestToken('test-token')
    mockLibraryList([{id: 'test-library-id'}])
    mockAspectQuery('test-library-id', [
      {
        _id: 'caption',
        _type: 'sanity.asset.aspect',
        definition: {name: 'caption', title: 'Caption', type: 'string'},
      },
    ])
    mockFsAccess.mockRejectedValue(new Error('ENOENT'))
    mockFsMkdir.mockResolvedValue(undefined)
    mockFsWriteFile.mockResolvedValue(undefined)
    mockConfirm.mockRejectedValue(Object.assign(new Error('SIGINT'), {name: 'ExitPromptError'}))

    const {error, stderr} = await testCommand(MediaPullAspectsCommand, [], {mocks: defaultMocks})

    expect(error?.oclif?.exit).toBe(exitCodes.SIGINT)
    expect(stderr).toContain('Aborted by user')
    expect(stderr).not.toContain('Failed to pull aspects')
  })

  test('reports an empty library without writing anything', async () => {
    createTestToken('test-token')
    mockLibraryList([{id: 'test-library-id'}])
    mockAspectQuery('test-library-id', [])

    const {stdout} = await testCommand(MediaPullAspectsCommand, [], {mocks: defaultMocks})

    expect(mockFsWriteFile).not.toHaveBeenCalled()
    expect(stdout).toContain('no stored aspects')
  })
})
