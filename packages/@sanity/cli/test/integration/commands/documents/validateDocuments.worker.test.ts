import {Readable} from 'node:stream'

import {type loadStudioCliTooling} from '@sanity/cli-core'
import {createClient} from '@sanity/client'
import {type Rule, type ValidationContext} from '@sanity/types'
import {type ValidationLocaleSource} from '@sanity/validation'
import {of} from 'rxjs'
import {createWorkspaceFromConfig} from 'sanity'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

const mocks = vi.hoisted(() => ({
  cleanup: vi.fn(),
  customValidation: vi.fn<(value: unknown, context: ValidationContext) => Promise<string | true>>(),
  emit: vi.fn(),
  end: vi.fn(),
  exportFinished: vi.fn(),
  getProjectCliClient: vi.fn(),
  getStudioWorkspaces: vi.fn(),
  workerData: {
    clientConfig: {apiVersion: '2025-02-19', useCdn: false},
    level: undefined as 'error' | undefined,
    maxFetchConcurrency: undefined as number | undefined,
    ndjsonFilePath: '/documents.ndjson' as string | undefined,
    studioHost: undefined as string | undefined,
    workDir: '/studio',
  },
}))

const baseDocuments = [
  {_id: 'author', _type: 'author', name: 'Published author'},
  ...['published-category', 'category-2', 'category-3', 'category-4', 'category-5'].map((_id) => ({
    _id,
    _type: 'category',
  })),
  {_id: 'published-post', _type: 'post', author: {_ref: 'author', _type: 'reference'}},
  {_id: 'drafts.post', _type: 'post', author: {_ref: 'author', _type: 'reference'}},
].map((document) => ({...document, _rev: 'rev1'}))

const releaseDocuments = [
  {_id: 'versions.release-a.release-author', _type: 'author', name: 'Release author'},
  {_id: 'versions.release-b.other-category', _type: 'category'},
  {_id: 'drafts.draft-category', _type: 'category'},
  {_id: 'removed-category', _type: 'category'},
  {_id: 'versions.release-a.removed-category', _system: {delete: true}, _type: 'category'},
  {
    _id: 'versions.release-a.post',
    _type: 'post',
    author: {_ref: 'release-author', _type: 'reference'},
    categories: [
      'published-category',
      'other-category',
      'draft-category',
      'missing-category',
      'removed-category',
    ].map((id) => ({_key: id, _ref: id, _type: 'reference'})),
  },
  {
    _id: 'published-release-post',
    _type: 'post',
    author: {_ref: 'release-author', _type: 'reference'},
  },
  {_id: 'drafts.release-post', _type: 'post', author: {_ref: 'release-author', _type: 'reference'}},
].map((document) => ({...document, _rev: 'rev1'}))

let documents = baseDocuments

vi.mock('node:worker_threads', () => ({
  isMainThread: false,
  parentPort: {},
  workerData: mocks.workerData,
}))
vi.mock('node:fs', () => ({
  default: {
    createReadStream: () =>
      Readable.from([
        Buffer.from(documents.map((document) => JSON.stringify(document)).join('\n')),
      ]),
    createWriteStream: () => ({close: (callback: () => void) => callback(), write: vi.fn()}),
    promises: {rm: mocks.cleanup},
  },
}))
vi.mock('@sanity/cli-core', () => ({
  getProjectCliClient: mocks.getProjectCliClient,
  getStudioWorkspaces: mocks.getStudioWorkspaces,
  getWorkspace: (workspaces: unknown[]) => workspaces[0],
}))
vi.mock('@sanity/worker-channels', () => ({
  WorkerChannelReporter: {
    from: () => ({
      event: {
        exportFinished: mocks.exportFinished,
        loadedDocumentCount: vi.fn(),
        loadedReferenceIntegrity: vi.fn(),
        loadedWorkspace: vi.fn(),
      },
      stream: {
        exportProgress: {emit: vi.fn(), end: vi.fn()},
        validation: {emit: mocks.emit, end: mocks.end},
      },
    }),
  },
}))

describe('document validation worker', () => {
  beforeEach(async () => {
    const actualCliCore = await vi.importActual<{
      loadStudioCliTooling: typeof loadStudioCliTooling
    }>('@sanity/cli-core')
    const {compileSchema} = await actualCliCore.loadStudioCliTooling(import.meta.dirname)
    vi.resetModules()
    documents = baseDocuments
    mocks.customValidation.mockResolvedValue(true)
    mocks.workerData.level = undefined
    mocks.workerData.maxFetchConcurrency = undefined
    mocks.workerData.ndjsonFilePath = '/documents.ndjson'
    mocks.workerData.studioHost = undefined
    vi.spyOn(process, 'exit').mockImplementation(() => undefined as never)
    mocks.getStudioWorkspaces.mockResolvedValue([
      {
        basePath: '/',
        dataset: 'production',
        name: 'default',
        projectId: 'test-project',
        schema: compileSchema({
          name: 'default',
          types: [
            {fields: [{name: 'name', type: 'string'}], name: 'author', type: 'document'},
            {
              fields: [{name: 'title', type: 'string'}],
              name: 'category',
              type: 'document',
              validation: (rule: Rule) => rule.custom(mocks.customValidation),
            },
            {
              fields: [
                {name: 'author', to: [{type: 'author'}], type: 'reference'},
                {
                  name: 'categories',
                  of: [{to: [{type: 'category'}], type: 'reference'}],
                  type: 'array',
                },
              ],
              name: 'post',
              type: 'document',
            },
          ],
        }),
      },
    ])
    mocks.getProjectCliClient.mockResolvedValue({
      config: () => ({}),
      fetch: async () => documents.length,
      getDataUrl: (_operation: string, ids: string) => ids,
      getUrl: () => 'https://example.test/export',
      request: async ({url}: {url: string}) => ({
        omitted: url.split(',').map((id) => ({id, reason: 'existence'})),
      }),
    })
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(documents.map((document) => JSON.stringify(document)).join('\n')),
    )
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  test.each([
    {basePath: '/', pathname: '/intent/edit/id=published-post;type=post'},
    {basePath: '/editorial', pathname: '/editorial/intent/edit/id=published-post;type=post'},
  ])('includes the workspace base path $basePath in edit links', async ({basePath, pathname}) => {
    const [workspace] = await mocks.getStudioWorkspaces()
    mocks.getStudioWorkspaces.mockResolvedValue([{...workspace, basePath}])
    mocks.workerData.studioHost = 'https://example.test'

    await import('../../../../src/actions/documents/validateDocuments.worker.js')

    const result = mocks.emit.mock.calls.find(([event]) => event.documentId === 'published-post')
    expect(result?.[0].intentUrl).toBe(`https://example.test${pathname}`)
  })

  test('shares the fetch limit across documents and reconfigured clients', async () => {
    const gate = Promise.withResolvers<void>()
    let active = 0
    let peak = 0
    mocks.workerData.maxFetchConcurrency = 2
    mocks.customValidation.mockImplementation(async (_value, context) => {
      await context.getClient({apiVersion: '2025-02-19'}).withConfig({useCdn: false}).fetch('*[]')
      return true
    })
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      active++
      peak = Math.max(peak, active)
      await gate.promise
      active--
      return Response.json({ms: 0, result: true})
    })

    const validation = import('../../../../src/actions/documents/validateDocuments.worker.js')
    try {
      await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
    } finally {
      gate.resolve()
      await validation
    }

    expect(fetch).toHaveBeenCalledTimes(documents.filter(({_type}) => _type === 'category').length)
    expect(peak).toBe(2)
    expect(mocks.end).toHaveBeenCalledOnce()
  })

  test.each([
    {locale: 'en-US', message: 'Please enter the article title'},
    {locale: 'nb-NO', message: 'Skriv inn artikkeltittelen'},
  ])('preserves workspace translations and locale ($locale)', async ({locale, message}) => {
    const workspace = await createWorkspaceFromConfig({
      auth: {
        state: of({
          authenticated: false,
          client: createClient({
            apiVersion: '2025-02-19',
            dataset: 'production',
            projectId: 'test-project',
            useCdn: false,
          }),
          currentUser: null,
        }),
      },
      dataset: 'production',
      i18n: {
        bundles: [
          {
            locale,
            namespace: 'custom-validation',
            resources: async () => ({'title-required': message}),
          },
        ],
        locales: () => [{id: locale, title: locale, weekInfo: {firstDay: 1, weekend: [6, 7]}}],
      },
      name: 'default',
      projectId: 'test-project',
      schema: {
        types: [
          {
            fields: [
              {
                name: 'title',
                type: 'string',
                validation: (rule: Rule) =>
                  rule.required().error({
                    'en-US': 'Title is required',
                    'nb-NO': 'Tittel er påkrevd',
                  }),
              },
            ],
            name: 'category',
            type: 'document',
            validation: (rule: Rule) => rule.custom(mocks.customValidation),
          },
        ],
      },
    })
    await vi.waitFor(() => expect(workspace.i18n.currentLocale.id).toBe(locale))
    mocks.getStudioWorkspaces.mockResolvedValue([workspace])
    mocks.customValidation.mockImplementation(async (_value, context) => {
      const {i18n} = context as ValidationContext & {i18n: ValidationLocaleSource}
      await i18n.loadNamespaces(['custom-validation'])
      return i18n.t('custom-validation:title-required')
    })

    await import('../../../../src/actions/documents/validateDocuments.worker.js')

    expect(mocks.emit).toHaveBeenCalledTimes(documents.length)
    expect(mocks.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        documentId: 'published-category',
        level: 'error',
        markers: expect.arrayContaining([
          expect.objectContaining({level: 'error', message, path: []}),
          expect.objectContaining({
            level: 'error',
            message: locale === 'en-US' ? 'Title is required' : 'Tittel er påkrevd',
            path: ['title'],
          }),
        ]),
      }),
    )
  })

  test('excludes managed documents from file validation and progress counts', async () => {
    documents = [
      ...documents,
      {
        _id: 'sanity-preview-url-secret.share-access',
        _rev: 'rev1',
        _type: 'sanity.previewUrlShareAccess',
      },
      {_id: 'image-asset', _rev: 'rev1', _type: 'sanity.imageAsset'},
      {_id: 'system-group', _rev: 'rev1', _type: 'system.group'},
    ]
    mocks.workerData.level = 'error'

    await import('../../../../src/actions/documents/validateDocuments.worker.js')

    expect(mocks.exportFinished).toHaveBeenCalledWith({
      totalDocumentsToValidate: baseDocuments.length,
    })
    expect(mocks.emit.mock.calls.map(([result]) => result.documentId).toSorted()).toEqual(
      baseDocuments.map((document) => document._id).toSorted(),
    )
    expect(mocks.emit.mock.calls.map(([result]) => result.validatedCount)).toEqual(
      baseDocuments.map((_, index) => index + 1),
    )
    expect(mocks.end).toHaveBeenCalledOnce()
  })

  test('reports incomplete validation even when warnings are filtered out', async () => {
    documents = [...documents, {_id: 'unknown-document', _rev: 'rev1', _type: 'unknown'}]
    mocks.workerData.level = 'error'

    await import('../../../../src/actions/documents/validateDocuments.worker.js')

    const results = mocks.emit.mock.calls.map(([result]) => result)
    expect(results.find((result) => result.documentId === 'unknown-document')).toMatchObject({
      level: 'error',
      markers: [
        {
          level: 'error',
          message:
            'Document validation is incomplete. Check the schema and any reported validation errors, then rerun this command.',
          path: [],
        },
      ],
    })
  })

  test('preserves execution errors without adding a duplicate incomplete-validation error', async () => {
    mocks.customValidation.mockRejectedValue(new Error('Validator unavailable'))

    await import('../../../../src/actions/documents/validateDocuments.worker.js')

    const results = mocks.emit.mock.calls.map(([result]) => result)
    expect(results.find((result) => result.documentId === 'published-category')).toMatchObject({
      level: 'error',
      markers: [
        expect.objectContaining({
          level: 'error',
          message: expect.stringContaining('Validator unavailable'),
        }),
      ],
    })
  })

  test('reports a timed-out document and continues validating other documents', async () => {
    const signal = AbortSignal.abort(new DOMException('Validation timed out', 'TimeoutError'))
    const timeout = vi
      .spyOn(AbortSignal, 'timeout')
      .mockReturnValue(new AbortController().signal)
      .mockReturnValueOnce(signal)

    await import('../../../../src/actions/documents/validateDocuments.worker.js')

    expect(timeout).toHaveBeenCalledWith(30_000)
    expect(mocks.emit).toHaveBeenCalledTimes(documents.length)
    const results = mocks.emit.mock.calls.map(([result]) => result)
    expect(results.find((result) => result.documentId === 'author')).toMatchObject({
      level: 'error',
      markers: [
        {
          level: 'error',
          message: 'Exception occurred while validating value: Validation timed out',
          path: [],
        },
      ],
    })
    expect(results.find((result) => result.documentId === 'published-category')).toMatchObject({
      level: 'info',
      markers: [],
    })
    expect(mocks.end).toHaveBeenCalledOnce()
  })

  test.each(['file', 'export'])(
    'validates published references when reading from %s',
    async (source) => {
      mocks.workerData.ndjsonFilePath = source === 'file' ? '/documents.ndjson' : undefined

      await import('../../../../src/actions/documents/validateDocuments.worker.js')

      expect(mocks.emit).toHaveBeenCalledTimes(documents.length)
      for (const [result] of mocks.emit.mock.calls) {
        expect(result.markers).toEqual([])
      }
      expect(mocks.cleanup).toHaveBeenCalledTimes(source === 'export' ? 1 : 0)
    },
  )

  test.each(['file', 'export'])(
    'validates references in their release when reading from %s',
    async (source) => {
      documents = [...baseDocuments, ...releaseDocuments]
      mocks.workerData.ndjsonFilePath = source === 'file' ? '/documents.ndjson' : undefined
      vi.mocked(globalThis.fetch).mockResolvedValue(
        new Response(documents.map((document) => JSON.stringify(document)).join('\n')),
      )

      await import('../../../../src/actions/documents/validateDocuments.worker.js')

      expect(mocks.emit).toHaveBeenCalledTimes(documents.length)
      const results = mocks.emit.mock.calls.map(([result]) => result)
      const releasePost = results.find((result) => result.documentId === 'versions.release-a.post')
      expect(releasePost.markers).toEqual(
        ['other-category', 'draft-category', 'missing-category', 'removed-category'].map((id) =>
          expect.objectContaining({
            level: 'error',
            message: 'Referenced document must be published',
            path: ['categories', {_key: id}],
          }),
        ),
      )
      for (const id of ['published-release-post', 'drafts.release-post']) {
        expect(results.find((result) => result.documentId === id).markers).toEqual([
          expect.objectContaining({
            level: 'error',
            message: 'Referenced document must be published',
            path: ['author'],
          }),
        ])
      }
      expect(mocks.cleanup).toHaveBeenCalledTimes(source === 'export' ? 1 : 0)
    },
  )

  test.each([
    [401, 'Unauthorized', '{"error":{"description":"Unauthenticated"}}', 'Unauthenticated'],
    [
      403,
      'Forbidden',
      '{"error":{"description":"Insufficient permissions"}}',
      'Insufficient permissions',
    ],
    [502, 'Bad Gateway', 'Bad Gateway', 'Export failed (HTTP 502 Bad Gateway)'],
  ])('fails cleanly when export returns HTTP %i', async (status, statusText, body, expected) => {
    mocks.workerData.ndjsonFilePath = undefined
    vi.mocked(globalThis.fetch).mockResolvedValue(new Response(body, {status, statusText}))

    await expect(
      import('../../../../src/actions/documents/validateDocuments.worker.js'),
    ).rejects.toThrow(expected)

    expect(mocks.emit).not.toHaveBeenCalled()
    expect(mocks.cleanup).not.toHaveBeenCalled()
  })
})
