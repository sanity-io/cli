import {type Stats} from 'node:fs'
import {
  access,
  constants,
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  rm,
  rmdir,
  writeFile,
} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {testCommand} from '@sanity/cli-test'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {CreateMigrationCommand} from '../create.js'

const mocks = vi.hoisted(() => ({
  confirm: vi.fn(),
  input: vi.fn(),
  select: vi.fn(),
}))

const mockTemplates = vi.hoisted(() => ({
  minimalAdvanced: vi.fn(),
  minimalSimple: vi.fn(),
  renameField: vi.fn(),
  renameType: vi.fn(),
  stringToPTE: vi.fn(),
}))

vi.mock('node:fs')

vi.mock('node:fs/promises', async (importOriginal) => {
  const {constants} = await importOriginal<typeof import('node:fs/promises')>()
  return {
    access: vi.fn(),
    constants,
    copyFile: vi.fn(),
    lstat: vi.fn(async () => {
      throw Object.assign(new Error('Not found'), {code: 'ENOENT'})
    }),
    mkdir: vi.fn(),
    mkdtemp: vi.fn(),
    rm: vi.fn(async () => {}),
    rmdir: vi.fn(async () => {}),
    writeFile: vi.fn(),
  }
})

vi.mock('@sanity/cli-core/ux', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sanity/cli-core/ux')>()
  return {
    ...actual,
    confirm: mocks.confirm,
    input: mocks.input,
    select: mocks.select,
  }
})

const mockProjectRoot = vi.hoisted(() => ({
  directory: '/test/path',
  path: '/test/path/sanity.config.ts',
  type: 'studio' as const,
}))

vi.mock('../../../actions/migration/templates/index.js', () => mockTemplates)

const defaultMocks = {
  cliConfig: {
    api: {
      projectId: 'test-project',
    },
  },
  projectRoot: mockProjectRoot,
}

const mockConfirm = mocks.confirm
const mockInput = mocks.input
const mockSelect = mocks.select
const mockAccess = vi.mocked(access)
const mockMkdir = vi.mocked(mkdir)
const mockMkdtemp = vi.mocked(mkdtemp)
const mockCopyFile = vi.mocked(copyFile)
const mockWriteFile = vi.mocked(writeFile)
const unattendedDirectory = path.resolve(
  mockProjectRoot.directory,
  'migrations',
  'add-event-details',
)
const stagingPrefix = path.join(tmpdir(), 'sanity-migration-')
const stagingDirectory = `${stagingPrefix}temp`
const stagedFile = path.join(stagingDirectory, 'template')

describe('#migration:create', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  test('prompts user to enter title when no title argument is provided', async () => {
    await testCommand(CreateMigrationCommand, [], {
      mocks: defaultMocks,
    })

    expect(mockInput).toHaveBeenCalledWith({
      message: 'Title of migration (e.g. "Rename field from location to address")',
      validate: expect.any(Function),
    })
  })

  test('skips title prompt when title is provided', async () => {
    await testCommand(CreateMigrationCommand, ['Migration Title'], {
      mocks: defaultMocks,
    })

    expect(mockInput).toHaveBeenCalledWith({
      message:
        'Type of documents to migrate. You can add multiple types separated by comma (optional)',
    })
  })

  test.each(['--yes', '-y'])(
    'creates a minimal migration without prompts with %s',
    async (flag) => {
      mockTemplates.minimalSimple.mockReturnValue('migration contents')
      mockMkdir.mockResolvedValue(undefined)
      mockMkdtemp.mockResolvedValue(stagingDirectory)

      const {error} = await testCommand(CreateMigrationCommand, ['Add event details', flag], {
        mocks: defaultMocks,
      })

      expect(error).toBeUndefined()
      expect(mockInput).not.toHaveBeenCalled()
      expect(mockSelect).not.toHaveBeenCalled()
      expect(mockConfirm).not.toHaveBeenCalled()
      expect(mockTemplates.minimalSimple).toHaveBeenCalledWith({
        documentTypes: [],
        migrationName: 'Add event details',
      })
      expect(mockMkdtemp).toHaveBeenCalledWith(stagingPrefix)
      expect(mockWriteFile).toHaveBeenCalledWith(stagedFile, 'migration contents', {flag: 'wx'})
      expect(mockMkdir).toHaveBeenCalledWith(unattendedDirectory)
      expect(copyFile).toHaveBeenCalledWith(
        stagedFile,
        path.join(unattendedDirectory, 'index.ts'),
        constants.COPYFILE_EXCL,
      )
      expect(rm).toHaveBeenCalledExactlyOnceWith(stagingDirectory, {force: true, recursive: true})
    },
  )

  test('requires a title when --yes is passed', async () => {
    const {error} = await testCommand(CreateMigrationCommand, ['--yes'], {
      mocks: defaultMocks,
    })

    expect(error?.message).toContain('Pass a migration title with --yes')
    expect(error?.oclif?.exit).toBe(2)
    expect(mockInput).not.toHaveBeenCalled()
    expect(mockMkdir).not.toHaveBeenCalled()
  })

  test('refuses to overwrite an existing migration with --yes', async () => {
    mockMkdtemp.mockResolvedValue(stagingDirectory)
    mockMkdir
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(Object.assign(new Error('Already exists'), {code: 'EEXIST'}))

    const {error} = await testCommand(CreateMigrationCommand, ['Add event details', '--yes'], {
      mocks: defaultMocks,
    })

    expect(error?.message).toContain('already exists. Pass a different title')
    expect(error?.oclif?.exit).toBe(2)
    expect(mockConfirm).not.toHaveBeenCalled()
    expect(copyFile).not.toHaveBeenCalled()
    expect(rmdir).not.toHaveBeenCalledWith(unattendedDirectory)
  })

  test.each(['mjs', 'js', 'ts', 'cjs'])(
    'refuses an existing migration script with the same ID and extension %s',
    async (extension) => {
      const script = `${unattendedDirectory}.${extension}`
      await vi.mocked(lstat).withImplementation(
        async (file) => {
          if (file === script) return {} as Stats
          throw Object.assign(new Error('Not found'), {code: 'ENOENT'})
        },
        async () => {
          const {error} = await testCommand(
            CreateMigrationCommand,
            ['Add event details', '--yes'],
            {
              mocks: defaultMocks,
            },
          )

          expect(error?.oclif?.exit).toBe(2)
          expect(error?.message).toContain(`Migration path ${script} already exists`)
          expect(mockMkdtemp).not.toHaveBeenCalled()
          expect(copyFile).not.toHaveBeenCalled()
        },
      )
    },
  )

  test('cleans up a failed staging write so the same title can be retried', async () => {
    mockMkdtemp.mockResolvedValue(stagingDirectory)
    mockWriteFile.mockRejectedValueOnce(new Error('Write failed'))

    const {error} = await testCommand(CreateMigrationCommand, ['Add event details', '--yes'], {
      mocks: defaultMocks,
    })

    expect(error?.message).toBe('Failed to create migration file: Write failed')
    expect(rm).toHaveBeenCalledExactlyOnceWith(stagingDirectory, {force: true, recursive: true})
    expect(mockMkdir).not.toHaveBeenCalledWith(unattendedDirectory)

    const retry = await testCommand(CreateMigrationCommand, ['Add event details', '--yes'], {
      mocks: defaultMocks,
    })

    expect(retry.error).toBeUndefined()
    expect(copyFile).toHaveBeenCalledExactlyOnceWith(
      stagedFile,
      path.join(unattendedDirectory, 'index.ts'),
      constants.COPYFILE_EXCL,
    )
  })

  test('leaves a competing file alone when publishing the migration fails', async () => {
    mockMkdtemp.mockResolvedValue(stagingDirectory)
    mockCopyFile.mockRejectedValueOnce(Object.assign(new Error('Already exists'), {code: 'EEXIST'}))
    vi.mocked(rmdir).mockRejectedValueOnce(new Error('Directory is not empty'))

    const {error} = await testCommand(CreateMigrationCommand, ['Add event details', '--yes'], {
      mocks: defaultMocks,
    })

    expect(error?.message).toBe('Failed to create migration file: Already exists')
    expect(rm).toHaveBeenCalledExactlyOnceWith(stagingDirectory, {force: true, recursive: true})
    expect(rmdir).toHaveBeenCalledExactlyOnceWith(unattendedDirectory)
  })

  test('errors gracefully if getProjectRoot fails', async () => {
    const projectRootError = Object.assign(new Error('No project root found'), {
      name: 'ProjectRootNotFoundError',
    })

    const {error} = await testCommand(CreateMigrationCommand, ['Migration Title'], {
      mocks: {
        ...defaultMocks,
        cliConfigError: projectRootError,
      },
    })

    expect(error?.message).toContain('No project root found')
  })

  test('prompts user for type of documents for migration after a valid migration name has been entered', async () => {
    mockInput.mockResolvedValueOnce('Migration Title')

    await testCommand(CreateMigrationCommand, [], {
      mocks: defaultMocks,
    })

    expect(mockInput.mock.calls[1]?.[0]).toStrictEqual({
      message:
        'Type of documents to migrate. You can add multiple types separated by comma (optional)',
    })
  })

  test('prompts user for template selection after migration name and optional document types', async () => {
    mockInput.mockResolvedValueOnce('document-1, document-2, document-3')

    await testCommand(CreateMigrationCommand, ['Migration Title'], {
      mocks: defaultMocks,
    })

    expect(mockSelect).toHaveBeenCalledWith({
      choices: [
        {
          name: 'Minimalistic migration to get you started',
          value: 'Minimalistic migration to get you started',
        },
        {
          name: 'Rename an object type',
          value: 'Rename an object type',
        },
        {
          name: 'Rename a field',
          value: 'Rename a field',
        },
        {
          name: 'Convert string field to Portable Text',
          value: 'Convert string field to Portable Text',
        },
        {
          name: 'Advanced template using async iterators providing more fine grained control',
          value: 'Advanced template using async iterators providing more fine grained control',
        },
      ],
      message: 'Select a template',
    })
  })

  test('creates directory when it does not exist', async () => {
    mockInput.mockResolvedValueOnce('document-1, document-2, document-3')
    mockSelect.mockResolvedValue('Rename a field')
    mockAccess.mockRejectedValue(new Error('ENOENT: no such file or directory'))

    await testCommand(CreateMigrationCommand, ['Migration Title'], {
      mocks: defaultMocks,
    })

    expect(mockMkdir).toHaveBeenCalledWith(
      expect.stringContaining(path.join('test', 'path', 'migrations', 'migration-title')),
      {
        recursive: true,
      },
    )
    expect(mockConfirm).not.toHaveBeenCalled()
  })

  test('errors instead of writing into the migrations folder when the title slugifies to empty', async () => {
    mockInput.mockResolvedValueOnce('')
    mockSelect.mockResolvedValue('Rename a field')
    mockAccess.mockRejectedValue(new Error('ENOENT: no such file or directory'))

    const {error} = await testCommand(CreateMigrationCommand, ['!!!'], {
      mocks: defaultMocks,
    })

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('valid migration name')
    expect(error?.oclif?.exit).toBe(1)
    expect(mockMkdir).not.toHaveBeenCalled()
    expect(mockWriteFile).not.toHaveBeenCalled()
  })

  test('prompts the user to overwrite when directory already exists', async () => {
    mockInput.mockResolvedValueOnce('document-1, document-2, document-3')
    mockSelect.mockResolvedValue('Rename a field')
    mockAccess.mockResolvedValue()
    mockConfirm.mockResolvedValue(true)

    await testCommand(CreateMigrationCommand, ['My Migration'], {
      mocks: defaultMocks,
    })

    expect(mockConfirm).toHaveBeenCalledWith({
      default: false,
      message: expect.stringContaining('already exists. Overwrite?'),
    })
    const confirmMessage = mockConfirm.mock.calls[0]?.[0]?.message ?? ''
    expect(confirmMessage).toContain(path.join('test', 'path', 'migrations', 'my-migration'))
    expect(mockMkdir).toHaveBeenCalled()
  })

  test('does not create directory when user declines overwrite', async () => {
    mockInput.mockResolvedValueOnce('document-1, document-2, document-3')
    mockSelect.mockResolvedValue('Rename a field')
    mockAccess.mockResolvedValue()
    mockConfirm.mockResolvedValue(false)

    await testCommand(CreateMigrationCommand, ['My Migration'], {
      mocks: defaultMocks,
    })

    expect(mockConfirm).toHaveBeenCalled()
    expect(mockMkdir).not.toHaveBeenCalled()
  })

  test('creates directory after user confirms overwrite', async () => {
    mockInput.mockResolvedValueOnce('document-1, document-2, document-3')
    mockSelect.mockResolvedValue('Rename a field')
    mockAccess.mockResolvedValue()
    mockConfirm.mockResolvedValue(true)

    await testCommand(CreateMigrationCommand, ['My Migration'], {
      mocks: defaultMocks,
    })

    expect(mockConfirm).toHaveBeenCalled()
    expect(mockMkdir).toHaveBeenCalledWith(
      expect.stringContaining(path.join('test', 'path', 'migrations', 'my-migration')),
      {
        recursive: true,
      },
    )
  })

  test('exits gracefully when directory creation fails', async () => {
    mockInput.mockResolvedValueOnce('document-1, document-2, document-3')
    mockSelect.mockResolvedValue('Rename a field')
    mockAccess.mockResolvedValue()
    mockMkdir.mockRejectedValue(new Error('Permission denied'))

    const {error} = await testCommand(CreateMigrationCommand, ['My Migration'], {
      mocks: defaultMocks,
    })

    expect(error).toBeDefined()
    expect(error?.message).toContain('Failed to create migration directory: Permission denied')
    expect(mockWriteFile).not.toHaveBeenCalled()
  })

  test('output migration instructions after migrations folder has been created', async () => {
    mockInput.mockResolvedValueOnce('document-1, document-2, document-3')
    mockSelect.mockResolvedValue('Rename a field')
    mockAccess.mockResolvedValue()
    mockMkdir.mockResolvedValue('test/path/migrations/my-migration')

    const {stdout} = await testCommand(CreateMigrationCommand, ['My Migration'], {
      mocks: defaultMocks,
    })

    expect(mockWriteFile).toHaveBeenCalled()

    expect(stdout).toContain('Migration created!')
    expect(stdout).toContain(path.join('test', 'path', 'migrations', 'my-migration', 'index.ts'))
    expect(stdout).toContain('sanity migration run my-migration')
  })

  test('creates minimalSimple template in migration folder when user selects it', async () => {
    mockInput.mockResolvedValueOnce('document-1, document-2, document-3')
    mockSelect.mockResolvedValue('Minimalistic migration to get you started')
    mockAccess.mockResolvedValue()
    mockMkdir.mockResolvedValue('test/path/migrations/my-migration')

    await testCommand(CreateMigrationCommand, ['My Migration'], {
      mocks: defaultMocks,
    })

    expect(mockTemplates.minimalSimple).toHaveBeenCalled()
  })

  test('creates renameType template in migration folder when user selects it', async () => {
    mockInput.mockResolvedValueOnce('document-1, document-2, document-3')
    mockSelect.mockResolvedValue('Rename an object type')
    mockAccess.mockResolvedValue()
    mockMkdir.mockResolvedValue('test/path/migrations/my-migration')

    await testCommand(CreateMigrationCommand, ['My Migration'], {
      mocks: defaultMocks,
    })

    expect(mockTemplates.renameType).toHaveBeenCalled()
  })

  test('creates renameField template in migration folder when user selects it', async () => {
    mockInput.mockResolvedValueOnce('document-1, document-2, document-3')
    mockSelect.mockResolvedValue('Rename a field')
    mockAccess.mockResolvedValue()
    mockMkdir.mockResolvedValue('test/path/migrations/my-migration')

    await testCommand(CreateMigrationCommand, ['My Migration'], {
      mocks: defaultMocks,
    })

    expect(mockTemplates.renameField).toHaveBeenCalled()
  })

  test('creates stringToPTE template in migration folder when user selects it', async () => {
    mockInput.mockResolvedValueOnce('document-1, document-2, document-3')
    mockSelect.mockResolvedValue('Convert string field to Portable Text')
    mockAccess.mockResolvedValue()
    mockMkdir.mockResolvedValue('test/path/migrations/my-migration')

    await testCommand(CreateMigrationCommand, ['My Migration'], {
      mocks: defaultMocks,
    })

    expect(mockTemplates.stringToPTE).toHaveBeenCalled()
  })

  test('creates minimalAdvanced template in migration folder when user selects it', async () => {
    mockInput.mockResolvedValueOnce('document-1, document-2, document-3')
    mockSelect.mockResolvedValue(
      'Advanced template using async iterators providing more fine grained control',
    )
    mockAccess.mockResolvedValue()
    mockMkdir.mockResolvedValue('test/path/migrations/my-migration')

    await testCommand(CreateMigrationCommand, ['My Migration'], {
      mocks: defaultMocks,
    })

    expect(mockTemplates.minimalAdvanced).toHaveBeenCalled()
  })

  test('exits gracefully when writing the template to the directory fails', async () => {
    mockInput.mockResolvedValueOnce('document-1, document-2, document-3')
    mockSelect.mockResolvedValue(
      'Advanced template using async iterators providing more fine grained control',
    )
    mockAccess.mockResolvedValue()
    mockMkdir.mockResolvedValue('test/path/migrations/my-migration')
    mockWriteFile.mockRejectedValue(new Error('Permission denied'))

    const {error, stdout} = await testCommand(CreateMigrationCommand, ['My Migration'], {
      mocks: defaultMocks,
    })

    expect(error).toBeDefined()
    expect(error?.message).toContain('Failed to create migration file: Permission denied')
    expect(stdout).toBe('')
  })
})
