import {type Schema} from '@sanity/types'
import {describe, expect, test} from 'vitest'

import {
  resolveGraphQLApiMetadata,
  resolveGraphQLApis,
  type SourceMetadata,
  type Workspace,
  type WorkspaceMetadata,
} from '../resolveGraphQLApisFromWorkspaces.js'

type Source = Omit<Workspace, 'unstable_sources'>

function createMockSchema(types: {name: string; type: string}[] = []): Schema {
  return {
    _original: {types},
  } as unknown as Schema
}

function createSource(overrides: Partial<Source> = {}): Source {
  return {
    dataset: 'production',
    name: 'default',
    projectId: 'proj1',
    schema: createMockSchema([{name: 'post', type: 'document'}]),
    ...overrides,
  }
}

/** Studio v7 resolves workspaces without sources. */
function createWorkspace(overrides: Partial<Source> = {}): Workspace {
  return createSource(overrides)
}

/** Studio v7 can list the workspace as its only source, for CLIs that read sources. */
function createShimmedWorkspace(overrides: Partial<Source> = {}): Workspace {
  const workspace = createSource(overrides)
  return {...workspace, unstable_sources: [workspace]}
}

/**
 * Studio v6 resolves the root source from the workspace config, spreads it onto the workspace and
 * lists it first in `unstable_sources`, followed by any sources configured in `unstable_sources`.
 */
function createV6Workspace(
  overrides: Partial<Source> = {},
  extra: Partial<Source>[] = [],
): Workspace {
  const root = createSource(overrides)
  return {...root, unstable_sources: [{...root}, ...extra.map((source) => ({...root, ...source}))]}
}

describe('resolveGraphQLApis', () => {
  describe.each([
    {createStudioWorkspace: createWorkspace, studio: 'Studio v7'},
    {createStudioWorkspace: createShimmedWorkspace, studio: 'Studio v7 with sources shim'},
    {createStudioWorkspace: createV6Workspace, studio: 'Studio v6'},
  ])('$studio workspaces', ({createStudioWorkspace}) => {
    test('resolves the API from the single workspace without config', () => {
      const workspace = createStudioWorkspace({dataset: 'staging', projectId: 'p1'})

      const result = resolveGraphQLApis({workspaces: [workspace]})

      expect(result).toEqual([
        {dataset: 'staging', projectId: 'p1', schemaTypes: [{name: 'post', type: 'document'}]},
      ])
    })

    test('infers the single workspace when the config does not name one', () => {
      const workspace = createStudioWorkspace({name: 'my-studio'})

      const result = resolveGraphQLApis({
        cliConfig: {graphql: [{tag: 'v1'}]},
        workspaces: [workspace],
      })

      expect(result).toEqual([
        {
          dataset: 'production',
          projectId: 'proj1',
          schemaTypes: [{name: 'post', type: 'document'}],
          tag: 'v1',
        },
      ])
    })

    test('resolves each configured workspace', () => {
      const ws1 = createStudioWorkspace({dataset: 'production', name: 'production'})
      const ws2 = createStudioWorkspace({
        dataset: 'staging',
        name: 'staging',
        projectId: 'p2',
        schema: createMockSchema([{name: 'author', type: 'document'}]),
      })

      const result = resolveGraphQLApis({
        cliConfig: {
          graphql: [
            {id: 'prod', workspace: 'production'},
            {id: 'staging', workspace: 'staging'},
          ],
        },
        workspaces: [ws1, ws2],
      })

      expect(result).toEqual([
        {
          dataset: 'production',
          id: 'prod',
          projectId: 'proj1',
          schemaTypes: [{name: 'post', type: 'document'}],
          workspace: 'production',
        },
        {
          dataset: 'staging',
          id: 'staging',
          projectId: 'p2',
          schemaTypes: [{name: 'author', type: 'document'}],
          workspace: 'staging',
        },
      ])
    })

    test('resolves a `source` that names the workspace', () => {
      const workspace = createStudioWorkspace({dataset: 'staging', name: 'studio'})

      const result = resolveGraphQLApis({
        cliConfig: {graphql: [{source: 'studio', workspace: 'studio'}]},
        workspaces: [workspace],
      })

      expect(result).toMatchObject([{dataset: 'staging', projectId: 'proj1'}])
    })

    test('throws when `source` names anything but the workspace', () => {
      const workspace = createStudioWorkspace({name: 'studio'})

      expect(() =>
        resolveGraphQLApis({
          cliConfig: {graphql: [{source: 'archive', workspace: 'studio'}]},
          workspaces: [workspace],
        }),
      ).toThrow('Source "archive" not found in workspace "studio"')
    })

    test('throws when multiple workspaces without graphql config', () => {
      const ws1 = createStudioWorkspace({name: 'ws1'})
      const ws2 = createStudioWorkspace({name: 'ws2'})

      expect(() => resolveGraphQLApis({workspaces: [ws1, ws2]})).toThrow(
        'Multiple workspaces/sources configured',
      )
    })

    test('throws when workspace name required but not specified', () => {
      const ws1 = createStudioWorkspace({name: 'ws1'})
      const ws2 = createStudioWorkspace({name: 'ws2'})

      expect(() =>
        resolveGraphQLApis({
          cliConfig: {graphql: [{tag: 'default'}]},
          workspaces: [ws1, ws2],
        }),
      ).toThrow('Must define `workspace` name')
    })

    test('throws when workspace not found', () => {
      const workspace = createStudioWorkspace({name: 'studio'})

      expect(() =>
        resolveGraphQLApis({
          cliConfig: {graphql: [{workspace: 'nonexistent'}]},
          workspaces: [workspace],
        }),
      ).toThrow('Workspace "nonexistent" not found')
    })
  })

  describe('Studio v6 workspaces with multiple sources', () => {
    const workspace = createV6Workspace({dataset: 'production', name: 'default'}, [
      {
        dataset: 'archive',
        name: 'archive',
        projectId: 'p2',
        schema: createMockSchema([{name: 'record', type: 'document'}]),
      },
    ])

    test('throws without graphql config', () => {
      expect(() => resolveGraphQLApis({workspaces: [workspace]})).toThrow(
        'Multiple workspaces/sources configured',
      )
    })

    test('resolves each configured source', () => {
      const result = resolveGraphQLApis({
        cliConfig: {
          graphql: [
            {source: 'default', tag: 'default', workspace: 'default'},
            {source: 'archive', tag: 'archive', workspace: 'default'},
          ],
        },
        workspaces: [workspace],
      })

      expect(result).toEqual([
        {
          dataset: 'production',
          projectId: 'proj1',
          schemaTypes: [{name: 'post', type: 'document'}],
          source: 'default',
          tag: 'default',
          workspace: 'default',
        },
        {
          dataset: 'archive',
          projectId: 'p2',
          schemaTypes: [{name: 'record', type: 'document'}],
          source: 'archive',
          tag: 'archive',
          workspace: 'default',
        },
      ])
    })

    test('selects the source named "default" when the config does not name one', () => {
      const result = resolveGraphQLApis({
        cliConfig: {graphql: [{workspace: 'default'}]},
        workspaces: [workspace],
      })

      expect(result).toMatchObject([{dataset: 'production', projectId: 'proj1'}])
    })

    test('throws when source not found', () => {
      expect(() =>
        resolveGraphQLApis({
          cliConfig: {graphql: [{source: 'nonexistent', workspace: 'default'}]},
          workspaces: [workspace],
        }),
      ).toThrow('Source "nonexistent" not found in workspace "default"')
    })
  })

  describe('error cases', () => {
    test('throws when no workspaces are provided', () => {
      expect(() => resolveGraphQLApis({workspaces: []})).toThrow('No studio configuration found')
    })

    test('throws when graphql config is empty array', () => {
      expect(() =>
        resolveGraphQLApis({
          cliConfig: {graphql: []},
          workspaces: [createWorkspace()],
        }),
      ).toThrow('No GraphQL APIs defined')
    })
  })

  describe('schema stripping', () => {
    test('strips non-serializable values from schema types', () => {
      const schema = createMockSchema([
        {
          // Nested plain objects should be preserved
          fields: [{name: 'title', type: 'string'}],
          name: 'post',
          type: 'document',
          // Functions should be stripped
          validation: () => true,
        } as unknown as {name: string; type: string},
      ])

      const result = resolveGraphQLApis({workspaces: [createWorkspace({schema})]})
      const schemaType = result[0].schemaTypes[0]

      expect(schemaType.name).toBe('post')
      expect(schemaType.type).toBe('document')
      expect(schemaType.fields).toEqual([{name: 'title', type: 'string'}])
      // validation function should be stripped
      expect((schemaType as unknown as Record<string, unknown>).validation).toBeUndefined()
    })

    test('handles schema with no _original', () => {
      const schema = {} as unknown as Schema

      const result = resolveGraphQLApis({workspaces: [createWorkspace({schema})]})
      expect(result[0].schemaTypes).toEqual([])
    })
  })
})

function createWorkspaceMetadata(
  overrides: Omit<Partial<WorkspaceMetadata>, 'sources'> & {sources?: SourceMetadata[]} = {},
): WorkspaceMetadata {
  const {sources, ...rest} = overrides
  const defaults = {
    dataset: 'production',
    name: 'default',
    projectId: 'proj1',
  }

  const merged = {...defaults, ...rest}
  const defaultSource = {dataset: merged.dataset, name: merged.name, projectId: merged.projectId}

  return {
    ...merged,
    sources: sources ? sources.map((s) => ({...defaultSource, ...s})) : [defaultSource],
  }
}

describe('resolveGraphQLApiMetadata', () => {
  describe('single workspace, no config', () => {
    test('returns metadata from the single workspace', () => {
      const ws = createWorkspaceMetadata()
      const result = resolveGraphQLApiMetadata({workspaces: [ws]})

      expect(result).toHaveLength(1)
      expect(result[0]).toMatchObject({dataset: 'production', projectId: 'proj1'})
    })

    test('does not include extracted or schemaErrors', () => {
      const ws = createWorkspaceMetadata()
      const result = resolveGraphQLApiMetadata({workspaces: [ws]})

      expect(result[0].extracted).toBeUndefined()
      expect(result[0].schemaErrors).toBeUndefined()
      expect(result[0].extractionError).toBeUndefined()
    })
  })

  describe('error cases', () => {
    test('throws when no workspaces are provided', () => {
      expect(() => resolveGraphQLApiMetadata({workspaces: []})).toThrow(
        'No studio configuration found',
      )
    })

    test('throws when workspace has empty projectId', () => {
      const ws = createWorkspaceMetadata({projectId: ''})

      expect(() => resolveGraphQLApiMetadata({workspaces: [ws]})).toThrow(
        'missing a projectId or dataset',
      )
    })

    test('throws when workspace has empty dataset', () => {
      const ws = createWorkspaceMetadata({dataset: ''})

      expect(() => resolveGraphQLApiMetadata({workspaces: [ws]})).toThrow(
        'missing a projectId or dataset',
      )
    })

    test('throws when source has empty projectId', () => {
      const ws = createWorkspaceMetadata({
        sources: [{dataset: 'production', name: 'default', projectId: ''}],
      })

      expect(() => resolveGraphQLApiMetadata({workspaces: [ws]})).toThrow(
        'Source "default" in workspace "default" is missing a projectId or dataset',
      )
    })

    test('throws when source has empty dataset', () => {
      const ws = createWorkspaceMetadata({
        sources: [{dataset: '', name: 'my-source', projectId: 'proj1'}],
      })

      expect(() => resolveGraphQLApiMetadata({workspaces: [ws]})).toThrow(
        'Source "my-source" in workspace "default" is missing a projectId or dataset',
      )
    })

    test('throws when multiple workspaces without graphql config', () => {
      const ws1 = createWorkspaceMetadata({name: 'ws1'})
      const ws2 = createWorkspaceMetadata({name: 'ws2'})

      expect(() => resolveGraphQLApiMetadata({workspaces: [ws1, ws2]})).toThrow(
        'Multiple workspaces/sources configured',
      )
    })

    test('throws when multiple sources in single workspace without graphql config', () => {
      const ws = createWorkspaceMetadata({
        sources: [
          {dataset: 'prod', name: 'source1', projectId: 'proj1'},
          {dataset: 'staging', name: 'source2', projectId: 'proj1'},
        ],
      })

      expect(() => resolveGraphQLApiMetadata({workspaces: [ws]})).toThrow(
        'Multiple workspaces/sources configured',
      )
    })

    test('throws when workspace has no sources', () => {
      const ws = createWorkspaceMetadata({sources: []})
      // Override sources to empty
      ws.sources = []

      expect(() => resolveGraphQLApiMetadata({workspaces: [ws]})).toThrow(
        'No sources (project ID / dataset) configured',
      )
    })
  })

  describe('with graphql config', () => {
    test('resolves metadata from explicit workspace', () => {
      const ws = createWorkspaceMetadata({dataset: 'staging', name: 'studio', projectId: 'p1'})

      const result = resolveGraphQLApiMetadata({
        cliConfig: {graphql: [{id: 'my-api', tag: 'v1', workspace: 'studio'}]},
        workspaces: [ws],
      })

      expect(result).toHaveLength(1)
      expect(result[0]).toMatchObject({
        dataset: 'staging',
        id: 'my-api',
        projectId: 'p1',
        tag: 'v1',
      })
    })

    test('infers single workspace when workspace name not specified', () => {
      const ws = createWorkspaceMetadata({name: 'my-studio'})

      const result = resolveGraphQLApiMetadata({
        cliConfig: {graphql: [{tag: 'default'}]},
        workspaces: [ws],
      })

      expect(result).toHaveLength(1)
      expect(result[0]).toMatchObject({dataset: 'production', projectId: 'proj1'})
    })

    test('uses dataset/projectId from workspace source', () => {
      const ws = createWorkspaceMetadata({dataset: 'ws-dataset', projectId: 'ws-proj'})

      const result = resolveGraphQLApiMetadata({
        cliConfig: {graphql: [{tag: 'default'}]},
        workspaces: [ws],
      })

      expect(result[0]).toMatchObject({dataset: 'ws-dataset', projectId: 'ws-proj'})
    })

    test('preserves all optional fields from apiDef', () => {
      const ws = createWorkspaceMetadata()

      const result = resolveGraphQLApiMetadata({
        cliConfig: {
          graphql: [
            {
              filterSuffix: 'Filter',
              generation: 'gen3',
              id: 'test-api',
              nonNullDocumentFields: true,
              playground: false,
              tag: 'staging',
            },
          ],
        },
        workspaces: [ws],
      })

      expect(result[0]).toMatchObject({
        filterSuffix: 'Filter',
        generation: 'gen3',
        id: 'test-api',
        nonNullDocumentFields: true,
        playground: false,
        tag: 'staging',
      })
    })

    test('resolves multiple APIs from config', () => {
      const ws1 = createWorkspaceMetadata({dataset: 'prod', name: 'prod', projectId: 'p1'})
      const ws2 = createWorkspaceMetadata({dataset: 'staging', name: 'staging', projectId: 'p1'})

      const result = resolveGraphQLApiMetadata({
        cliConfig: {
          graphql: [
            {id: 'prod-api', tag: 'default', workspace: 'prod'},
            {id: 'staging-api', tag: 'staging', workspace: 'staging'},
          ],
        },
        workspaces: [ws1, ws2],
      })

      expect(result).toHaveLength(2)
      expect(result[0]).toMatchObject({dataset: 'prod', id: 'prod-api', tag: 'default'})
      expect(result[1]).toMatchObject({dataset: 'staging', id: 'staging-api', tag: 'staging'})
    })

    test('throws when workspace name required but not specified', () => {
      const ws1 = createWorkspaceMetadata({name: 'ws1'})
      const ws2 = createWorkspaceMetadata({name: 'ws2'})

      expect(() =>
        resolveGraphQLApiMetadata({
          cliConfig: {graphql: [{tag: 'default'}]},
          workspaces: [ws1, ws2],
        }),
      ).toThrow('Must define `workspace` name')
    })

    test('throws when workspace not found', () => {
      const ws = createWorkspaceMetadata({name: 'studio'})

      expect(() =>
        resolveGraphQLApiMetadata({
          cliConfig: {graphql: [{workspace: 'nonexistent'}]},
          workspaces: [ws],
        }),
      ).toThrow('Workspace "nonexistent" not found')
    })

    test('defaults workspace lookup to "default" when name not specified', () => {
      const ws1 = createWorkspaceMetadata({name: 'default', projectId: 'default-proj'})
      const ws2 = createWorkspaceMetadata({name: 'other', projectId: 'other-proj'})

      const result = resolveGraphQLApiMetadata({
        cliConfig: {graphql: [{workspace: 'default'}]},
        workspaces: [ws1, ws2],
      })

      expect(result[0]).toMatchObject({projectId: 'default-proj'})
    })

    test('throws when graphql config is empty array', () => {
      const ws = createWorkspaceMetadata()

      expect(() =>
        resolveGraphQLApiMetadata({
          cliConfig: {graphql: []},
          workspaces: [ws],
        }),
      ).toThrow('No GraphQL APIs defined')
    })

    test('resolves metadata from explicit source', () => {
      const ws = createWorkspaceMetadata({
        name: 'studio',
        sources: [
          {dataset: 'production', name: 'main', projectId: 'p1'},
          {dataset: 'staging', name: 'staging', projectId: 'p2'},
        ],
      })

      const result = resolveGraphQLApiMetadata({
        cliConfig: {graphql: [{source: 'staging', tag: 'v1', workspace: 'studio'}]},
        workspaces: [ws],
      })

      expect(result).toHaveLength(1)
      expect(result[0]).toMatchObject({
        dataset: 'staging',
        projectId: 'p2',
        tag: 'v1',
      })
    })

    test('infers single source when source name not specified', () => {
      const ws = createWorkspaceMetadata({name: 'default'})

      const result = resolveGraphQLApiMetadata({
        cliConfig: {graphql: [{workspace: 'default'}]},
        workspaces: [ws],
      })

      expect(result).toHaveLength(1)
      expect(result[0]).toMatchObject({dataset: 'production', projectId: 'proj1'})
    })

    test('throws when source not found', () => {
      const ws = createWorkspaceMetadata({
        name: 'studio',
        sources: [{dataset: 'production', name: 'main', projectId: 'proj1'}],
      })

      expect(() =>
        resolveGraphQLApiMetadata({
          cliConfig: {graphql: [{source: 'nonexistent', workspace: 'studio'}]},
          workspaces: [ws],
        }),
      ).toThrow('Source "nonexistent" not found in workspace "studio"')
    })

    test('resolves multiple APIs from multiple sources', () => {
      const ws = createWorkspaceMetadata({
        name: 'default',
        sources: [
          {dataset: 'production', name: 'prod', projectId: 'p1'},
          {dataset: 'staging', name: 'staging', projectId: 'p1'},
        ],
      })

      const result = resolveGraphQLApiMetadata({
        cliConfig: {
          graphql: [
            {source: 'prod', tag: 'default', workspace: 'default'},
            {source: 'staging', tag: 'staging', workspace: 'default'},
          ],
        },
        workspaces: [ws],
      })

      expect(result).toHaveLength(2)
      expect(result[0]).toMatchObject({dataset: 'production', tag: 'default'})
      expect(result[1]).toMatchObject({dataset: 'staging', tag: 'staging'})
    })

    test('uses dataset/projectId from the resolved source', () => {
      const ws = createWorkspaceMetadata({
        sources: [{dataset: 'source-ds', name: 'default', projectId: 'source-proj'}],
      })

      const result = resolveGraphQLApiMetadata({
        cliConfig: {graphql: [{tag: 'default'}]},
        workspaces: [ws],
      })

      expect(result[0]).toMatchObject({dataset: 'source-ds', projectId: 'source-proj'})
    })
  })
})
