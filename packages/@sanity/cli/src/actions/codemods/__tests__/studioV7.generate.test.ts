import {describe, expect, test} from 'vitest'

import {
  buildData,
  type Manifest,
  pinnedVersions,
  removedEntries,
  unexplainedRemovals,
} from '../studioV7/generate.js'

const LAZY = 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver/lazy'
const source = {generatedAt: '2026-12-04T12:00:00Z', manifestCommit: 'abc', range: 'a..b'}

const manifest: Manifest = {
  changes: [
    {fate: 'kept', from: 'sanity', kind: 'type', name: 'BaseOptions'},
    {fate: 'removed', from: 'sanity', kind: 'runtime', name: 'useSource', note: 'Removed in v7.'},
    {
      fate: 'moved',
      from: 'sanity/desk',
      kind: 'runtime',
      name: 'deskTool',
      to: 'sanity/structure',
      toName: 'structureTool',
    },
    {
      fate: 'moved',
      from: 'sanity',
      kind: 'runtime',
      name: 'ChangeIndicator',
      note: `Moved to \`${LAZY}\`. Import it lazily.`,
      to: LAZY,
    },
    {
      fate: 'removed',
      from: 'sanity',
      kind: 'runtime',
      name: 'buildLegacyTheme',
      note: 'Removed in v7. Use `buildTheme`.',
    },
    {
      fate: 'moved',
      from: 'sanity',
      kind: 'type',
      name: 'SanityDocument',
      to: '@sanity/types',
      toName: 'SanityDocument',
    },
  ],
}

describe('pinnedVersions', () => {
  test('pins the packages released with sanity to the major, and its peer dependencies', () => {
    expect(
      pinnedVersions(
        [
          {
            name: 'sanity',
            peerDependencies: {react: '^19.3.1', 'styled-components': '^6.7.0'},
            version: '6.27.0',
          },
          {name: '@sanity/vision', version: '6.27.0'},
          {name: '@sanity/released-separately', version: '2.1.0'},
          {name: '@repo/internal', private: true, version: '6.27.0'},
          {name: 'groq', version: '6.27.0'},
        ],
        7,
      ),
    ).toEqual({
      '@sanity/vision': '^7',
      groq: '^7',
      react: '^19.3.1',
      sanity: '^7',
      'styled-components': '^6.7.0',
    })
  })
})

describe('removedEntries', () => {
  test('lists the import paths v7 drops, ignoring patterns and files', () => {
    expect(
      removedEntries(
        {
          exports: {
            '.': './lib/index.js',
            './desk': './lib/desk.js',
            './package.json': './package.json',
            './structure': './lib/structure.js',
            './styles/*.css': './lib/styles/*.css',
          },
        },
        {exports: {'.': './lib/index.js', './structure': './lib/structure.js'}},
      ),
    ).toEqual(['sanity/desk'])
  })
})

describe('buildData', () => {
  test('keeps moves and removals, sorted, with the source', () => {
    const {data, problems} = buildData(manifest, {exports: {}}, source)

    expect(problems).toEqual([])
    expect(data).toEqual({
      moved: [
        {
          from: 'sanity',
          internal: true,
          kind: 'runtime',
          name: 'ChangeIndicator',
          note: `Moved to \`${LAZY}\`. Import it lazily.`,
          to: LAZY,
        },
        {
          from: 'sanity',
          internal: false,
          kind: 'type',
          name: 'SanityDocument',
          note: 'Moved to `@sanity/types` as `SanityDocument`.',
          to: '@sanity/types',
        },
        {
          from: 'sanity/desk',
          internal: false,
          kind: 'runtime',
          name: 'deskTool',
          note: 'Moved to `sanity/structure` as `structureTool`.',
          to: 'sanity/structure',
          toName: 'structureTool',
        },
      ],
      packages: {pinned: {}},
      removed: [
        {
          from: 'sanity',
          kind: 'runtime',
          name: 'buildLegacyTheme',
          note: 'Removed in v7. Use `buildTheme`.',
        },
        {from: 'sanity', kind: 'runtime', name: 'useSource', note: 'Removed in v7.'},
      ],
      source,
    })
    expect(unexplainedRemovals(data).map((entry) => entry.name)).toEqual(['useSource'])
  })

  test('applies enriched notes, and only approved replacements', () => {
    const replacement = {from: 'sanity', kind: 'runtime' as const, name: 'useWorkspace'}

    const unapproved = buildData(
      manifest,
      {exports: {'sanity:useSource': {note: 'Use `useWorkspace`.', pr: 17_028, replacement}}},
      source,
    )
    const approved = buildData(
      manifest,
      {
        exports: {
          'sanity:useSource': {
            approved: true,
            note: 'Use `useWorkspace`.',
            pr: 17_028,
            replacement,
          },
        },
      },
      source,
    )

    expect(unapproved.data.removed[1]).toEqual({
      from: 'sanity',
      kind: 'runtime',
      name: 'useSource',
      note: 'Use `useWorkspace`.',
      pr: 17_028,
    })
    expect(approved.data.removed[1]).toEqual({...unapproved.data.removed[1], replacement})
    expect(unexplainedRemovals(approved.data)).toEqual([])
  })

  test('adds guidance to a moved export without dropping its original note', () => {
    const {data, problems} = buildData(
      manifest,
      {exports: {}, movedExportNotes: {'sanity/desk:deskTool': 'Use the configured builder.'}},
      source,
    )

    expect(problems).toEqual([])
    expect(data.moved.find(({name}) => name === 'deskTool')?.note).toBe(
      'Moved to `sanity/structure` as `structureTool`. Use the configured builder.',
    )
  })

  test('reports steps that disagree with the manifest', () => {
    const {problems} = buildData(
      manifest,
      {
        exports: {
          'sanity/desk:deskTool': {note: 'Moved, not removed.'},
          'sanity:gone': {note: 'Not in the manifest.'},
          'sanity:useSource': {approved: true},
        },
      },
      source,
    )

    expect(problems).toEqual([
      'sanity:useSource is approved, but has no replacement.',
      "sanity/desk:deskTool has migration steps, but the manifest doesn't list it as removed.",
      "sanity:gone has migration steps, but the manifest doesn't list it as removed.",
    ])
  })

  test('replaces renamed exports with the export their note names, unless turned off', () => {
    const renamed: Manifest = {
      changes: [
        {
          fate: 'removed',
          from: 'sanity',
          kind: 'type',
          name: 'SourceClientOptions',
          note: 'Renamed in v7. Each workspace is a single source now. `WorkspaceClientOptions` from `sanity` has the same options.',
          pullRequest: {number: 17_028, url: 'https://github.com/sanity-io/sanity/pull/17028'},
          reason: 'renamed',
        },
        {
          fate: 'removed',
          from: 'sanity/_singletons',
          kind: 'runtime',
          name: 'ValidationContext',
          note: 'Renamed in v7. Import `{ValidationMarkersContext}` from `sanity/_singletons` instead.',
          reason: 'renamed',
        },
        {
          fate: 'removed',
          from: 'sanity',
          kind: 'runtime',
          name: 'createAuthStore',
          note: 'Removed in v7. Pass the same options on the workspace `auth` config key.',
          pullRequest: {number: 16_046, url: 'https://github.com/sanity-io/sanity/pull/16046'},
          reason: 'superseded',
        },
      ],
    }

    const {data, problems} = buildData(renamed, {exports: {}}, source)

    expect(problems).toEqual([])
    expect(data.removed.map(({name, pr, replacement}) => ({name, pr, replacement}))).toEqual([
      {
        name: 'SourceClientOptions',
        pr: 17_028,
        replacement: {from: 'sanity', kind: 'type', name: 'WorkspaceClientOptions'},
      },
      {name: 'createAuthStore', pr: 16_046, replacement: undefined},
      {
        name: 'ValidationContext',
        pr: undefined,
        replacement: {
          from: 'sanity/_singletons',
          kind: 'runtime',
          name: 'ValidationMarkersContext',
        },
      },
    ])
    expect(
      buildData(renamed, {exports: {'sanity:SourceClientOptions': {approved: false}}}, source).data
        .removed[0]?.replacement,
    ).toBeUndefined()
  })

  test('reports a rename whose note does not name the new export', () => {
    expect(
      buildData(
        {
          changes: [
            {
              fate: 'removed',
              from: 'sanity',
              kind: 'type',
              name: 'X',
              note: 'Renamed.',
              reason: 'renamed',
            },
          ],
        },
        {exports: {}},
        source,
      ).problems,
    ).toEqual(["sanity:X is renamed, but its note doesn't name the export that replaces it."])
  })

  test('reports a move without a destination', () => {
    expect(
      buildData(
        {changes: [{fate: 'moved', from: 'sanity', kind: 'type', name: 'X'}]},
        {exports: {}},
        source,
      ).problems,
    ).toEqual(['sanity:X is moved, but the manifest has no `to`.'])
  })
})
