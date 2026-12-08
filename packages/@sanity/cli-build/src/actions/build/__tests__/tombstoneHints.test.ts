import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {addTombstoneHints, parseTombstoneHints} from '../tombstoneHints.js'

const mockReadFile = vi.hoisted(() => vi.fn())
const mockExportChangeHelp = vi.hoisted(() =>
  vi.fn<
    (
      exporter: string,
      name: string,
      readJson: (file: string) => Promise<unknown>,
    ) => Promise<string | undefined>
  >(),
)

vi.mock(import('node:fs/promises'), () => ({readFile: mockReadFile}))
vi.mock(import('../exportChanges.js'), () => ({exportChangeHelp: mockExportChangeHelp}))

const dts = `
import { t as Tombstone } from "./tombstone-abc.js";
/**
 * @deprecated Moved to \`sanity/_dangerously_use_private_internals_that_do_not_follow_semver/lazy\`.
 * Import it only from code that is loaded lazily.
 * @internal
 */
export declare const Preview: never
/**
 * @deprecated Removed in v7.
 */
export declare const useTimeAgo: Tombstone<'\`useTimeAgo\` was removed, use \\'useRelativeTime\\' from \`sanity/_dangerously_use_private_internals_that_do_not_follow_semver\`'>
/** @deprecated Removed in v7. */
export type CommentsContextValue = Tombstone<"\`CommentsContextValue\` was removed in v7">
/** @deprecated Removed in v7. Use \`useWorkspace\` instead. */
declare const useSource: never
/** @public */
export declare const definePlugin: (plugin: unknown) => unknown
export declare const DocumentStatus: Tombstone<\`\`>
`

describe('parseTombstoneHints', () => {
  test('reads the message of a branded tombstone, else the @deprecated notice', () => {
    expect(Object.fromEntries(parseTombstoneHints(dts))).toEqual({
      CommentsContextValue: '`CommentsContextValue` was removed in v7',
      Preview:
        'Moved to `sanity/_dangerously_use_private_internals_that_do_not_follow_semver/lazy`. Import it only from code that is loaded lazily.',
      useSource: 'Removed in v7. Use `useWorkspace` instead.',
      useTimeAgo:
        "`useTimeAgo` was removed, use 'useRelativeTime' from `sanity/_dangerously_use_private_internals_that_do_not_follow_semver`",
    })
  })

  test('reads the message of a branded type tombstone intersected with `{}`', () => {
    const types = [
      `export type Tooltip = Tombstone<'\`Tooltip\` moved to \`@sanity/ui/tooltip\`'> & {}`,
      `/** @deprecated Removed. */`,
      `declare type Menu = Tombstone$1<"\`Menu\` moved to \`@sanity/ui/menu\`"> & {};`,
      `export declare const useToast: Tombstone<'\`useToast\` moved to \`@sanity/ui/toast\`'>;`,
    ].join('\n')

    expect(Object.fromEntries(parseTombstoneHints(types))).toEqual({
      Menu: '`Menu` moved to `@sanity/ui/menu`',
      Tooltip: '`Tooltip` moved to `@sanity/ui/tooltip`',
      useToast: '`useToast` moved to `@sanity/ui/toast`',
    })
  })

  test('has no hint for an export without a tombstone or a deprecation notice', () => {
    const plain = `/** @public */\nexport declare function definePlugin(): void\nexport declare const Card: unknown\n`

    expect(parseTombstoneHints(plain)).toEqual(new Map())
  })

  test('keeps the first hint for a name declared twice', () => {
    const twice = `/** @deprecated First. */\nexport declare function f(): void\n/** @deprecated Second. */\nexport declare function f(a: string): void\n`

    expect(parseTombstoneHints(twice).get('f')).toBe('First.')
  })
})

function missingExport(name: string, exporter: string, line: number) {
  return {
    code: 'MISSING_EXPORT',
    exporter,
    kind: 'MISSING_EXPORT',
    message: `[MISSING_EXPORT] "${name}" is not exported by "${exporter}".\n   ╭─[ plugin.ts:${line}:9 ]\n───╯\n`,
  }
}

function buildError(logs: Array<{message: string}>) {
  return Object.assign(
    new Error(
      `Build failed with ${logs.length} errors:\n\n${logs.map((log) => log.message).join('\n')}`,
    ),
    {errors: logs},
  )
}

describe('addTombstoneHints', () => {
  beforeEach(() => {
    mockExportChangeHelp.mockResolvedValue(undefined)
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  test("adds the hint from the exporter's declarations to each missing export, reading each file once", async () => {
    mockReadFile.mockResolvedValue(dts)
    const logs = [
      missingExport('Preview', '/pkg/lib/index.js', 1),
      missingExport('NotATombstone', '/pkg/lib/index.js', 2),
      missingExport('useSource', '/pkg/lib/index.mjs', 3),
    ]
    const error = buildError(logs)

    expect(await addTombstoneHints(error)).toBe(error)
    expect(error.message).toBe(
      [
        'Build failed with 3 errors:\n',
        `${logs[0]!.message.trimEnd()}\nHelp: Moved to \`sanity/_dangerously_use_private_internals_that_do_not_follow_semver/lazy\`. Import it only from code that is loaded lazily.\n`,
        logs[1]!.message,
        `${logs[2]!.message.trimEnd()}\nHelp: Removed in v7. Use \`useWorkspace\` instead.\n`,
      ].join('\n'),
    )
    expect(mockReadFile).toHaveBeenCalledTimes(2)
    expect(mockReadFile).toHaveBeenCalledWith('/pkg/lib/index.d.ts', 'utf8')
    expect(mockReadFile).toHaveBeenCalledWith('/pkg/lib/index.d.mts', 'utf8')
  })

  test('prefers what the export-changes list of the installed sanity says, reading each file once', async () => {
    mockReadFile.mockImplementation(async (file: string) =>
      file.endsWith('.d.ts') ? dts : '{"sanity": {}}',
    )
    mockExportChangeHelp.mockImplementation(async (_exporter, name, readJson) => {
      expect(await readJson('/pkg/lib/export-changes.json')).toEqual({sanity: {}})
      return name === 'Preview' ? '`Preview` moved in Studio v7.' : undefined
    })
    const logs = [
      missingExport('Preview', '/pkg/lib/index.js', 1),
      missingExport('useSource', '/pkg/lib/index.js', 2),
    ]
    const error = buildError(logs)

    await addTombstoneHints(error)

    expect(error.message).toContain(
      `${logs[0]!.message.trimEnd()}\nHelp: \`Preview\` moved in Studio v7.\n`,
    )
    expect(error.message).toContain(
      `${logs[1]!.message.trimEnd()}\nHelp: Removed in v7. Use \`useWorkspace\` instead.\n`,
    )
    expect(mockExportChangeHelp).toHaveBeenCalledWith(
      '/pkg/lib/index.js',
      'Preview',
      expect.any(Function),
    )
    expect(
      mockReadFile.mock.calls.filter(([file]) => file === '/pkg/lib/export-changes.json'),
    ).toHaveLength(1)
  })

  test('leaves the error as it is without declarations or other missing exports', async () => {
    mockReadFile.mockRejectedValue(new Error('ENOENT'))
    const error = buildError([
      missingExport('Preview', '/pkg/lib/index.js', 1),
      {code: 'UNRESOLVED_IMPORT', message: 'Could not resolve "x"'},
      {code: 'MISSING_EXPORT', message: '[MISSING_EXPORT] without an exporter'},
      {code: 'MISSING_EXPORT', exporter: '/pkg/lib/index.js', message: 'Another wording'},
    ] as Array<{message: string}>)
    const {message} = error

    expect(await addTombstoneHints(error)).toBe(error)
    expect(error.message).toBe(message)
  })

  test('returns anything that is not a build error untouched', async () => {
    const plain = new Error('plain')
    for (const value of [plain, null, 'text', {errors: []}]) {
      expect(await addTombstoneHints(value)).toBe(value)
    }
    expect(mockReadFile).not.toHaveBeenCalled()
  })
})
