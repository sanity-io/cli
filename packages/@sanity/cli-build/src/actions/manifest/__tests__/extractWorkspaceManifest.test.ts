import {type Schema} from '@sanity/types'
import {type Workspace} from 'sanity'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {extractManifestSchemaTypes, extractWorkspaceManifest} from '../extractWorkspaceManifest.js'

const mockDoImport = vi.hoisted(() => vi.fn())
const mockResolveLocalPackageFrom = vi.hoisted(() => vi.fn())
const mockResolveLocalPackagePath = vi.hoisted(() => vi.fn())
const mockResolveIcon = vi.hoisted(() => vi.fn())
const mockStudioExtract = vi.hoisted(() => vi.fn())

vi.mock('@sanity/cli-core', () => ({
  doImport: mockDoImport,
  resolveLocalPackageFrom: mockResolveLocalPackageFrom,
  resolveLocalPackagePath: mockResolveLocalPackagePath,
}))

const workDir = '/studio'
const sanityUrl = new URL('file:///studio/node_modules/sanity/lib/index.js')
const schema = {name: 'default'} as unknown as Schema
const schemaTypes = [{name: 'post', type: 'document'}]

beforeEach(() => {
  mockDoImport.mockResolvedValue({resolveIcon: mockResolveIcon})
  mockResolveLocalPackagePath.mockReturnValue(sanityUrl)
  mockResolveLocalPackageFrom.mockResolvedValue({extractManifestSchemaTypes: mockStudioExtract})
  mockStudioExtract.mockReturnValue(schemaTypes)
})

afterEach(() => {
  vi.resetAllMocks()
})

describe('extractManifestSchemaTypes', () => {
  test("extracts with the @sanity/schema copy that belongs to the studio's sanity package", async () => {
    await expect(extractManifestSchemaTypes(schema, workDir)).resolves.toEqual(schemaTypes)

    expect(mockResolveLocalPackagePath).toHaveBeenCalledWith('sanity', workDir)
    expect(mockResolveLocalPackageFrom).toHaveBeenCalledWith('@sanity/schema/_internal', sanityUrl)
    expect(mockStudioExtract).toHaveBeenCalledWith(schema)
  })

  test('rejects when the studio schema package cannot be resolved', async () => {
    mockResolveLocalPackageFrom.mockRejectedValue(new Error('Failed to resolve package'))

    await expect(extractManifestSchemaTypes(schema, workDir)).rejects.toThrow(
      'Failed to resolve package',
    )
  })
})

describe('extractWorkspaceManifest', () => {
  test('combines workspace metadata, schema types, tools and icons', async () => {
    mockResolveIcon.mockImplementation(async ({title}: {title: string}) =>
      title === 'Vision' ? null : `<svg>${title}</svg>`,
    )
    const workspace = {
      basePath: '/blog',
      dataset: 'production',
      mediaLibrary: {enabled: true},
      name: 'blog',
      projectId: 'abc123',
      schema,
      subtitle: 'Production',
      title: 'Blog',
      tools: [
        {__internalApplicationType: 'sanity/structure', name: 'structure', title: 'Structure'},
        {name: 'vision', title: 'Vision'},
      ],
    } as unknown as Workspace

    await expect(extractWorkspaceManifest([workspace], workDir)).resolves.toEqual([
      {
        basePath: '/blog',
        dataset: 'production',
        icon: '<svg>Blog</svg>',
        mediaLibrary: {enabled: true},
        name: 'blog',
        projectId: 'abc123',
        schema: schemaTypes,
        subtitle: 'Production',
        title: 'Blog',
        tools: [
          {
            icon: '<svg>Structure</svg>',
            name: 'structure',
            title: 'Structure',
            type: 'sanity/structure',
          },
          {icon: null, name: 'vision', title: 'Vision', type: null},
        ],
      },
    ])
  })
})
