import {getProjectCliClient} from '@sanity/cli-core'
import {isRecord} from '@sanity/cli-core/util'

export const DOCUMENTS_API_VERSION = 'v2021-03-25'

/**
 * Response from the document availability endpoint
 */
export interface AvailabilityResponse {
  omitted: {id: string; reason: 'existence' | 'permission'}[]
}

interface DocumentsClientOptions {
  dataset: string
  projectId: string
}

function getDocumentsClient({dataset, projectId}: DocumentsClientOptions) {
  return getProjectCliClient({
    apiVersion: DOCUMENTS_API_VERSION,
    dataset,
    projectId,
    requireUser: true,
  })
}

interface GetDocumentCountOptions {
  dataset: string
  projectId: string
}

/**
 * Get the total count of documents in the dataset
 */
export async function getDocumentCount({
  dataset,
  projectId,
}: GetDocumentCountOptions): Promise<number> {
  const client = await getDocumentsClient({dataset, projectId})
  return client.fetch('length(*)')
}

interface ExportDocumentsOptions {
  dataset: string
  projectId: string
}

async function getExportErrorMessage(response: Response): Promise<string> {
  try {
    const body: unknown = JSON.parse(await response.text())
    if (isRecord(body)) {
      const nested = isRecord(body.error) ? [body.error.description, body.error.message] : []
      for (const value of [...nested, body.message, body.error]) {
        if (typeof value === 'string' && value.trim()) return value.trim()
      }
    }
  } catch {
    // Fall back to HTTP status for non-JSON error bodies
  }

  const status = [response.status, response.statusText].filter(Boolean).join(' ')
  return `Export failed (HTTP ${status})`
}

/**
 * Export all documents from the dataset as a streaming response
 */
export async function exportDocuments({
  dataset,
  projectId,
}: ExportDocumentsOptions): Promise<Response> {
  const client = await getDocumentsClient({dataset, projectId})
  const exportUrl = new URL(client.getUrl(`/data/export/${dataset}`, false))

  const {token} = client.config()
  const response = await fetch(exportUrl, {
    headers: new Headers({...(token && {Authorization: `Bearer ${token}`})}),
  })

  if (!response.ok) {
    throw new Error(await getExportErrorMessage(response))
  }

  return response
}

interface CheckDocumentAvailabilityOptions {
  dataset: string
  documentIds: string[]
  projectId: string
}

/**
 * Check the availability/existence of documents by their IDs
 */
export async function checkDocumentAvailability({
  dataset,
  documentIds,
  projectId,
}: CheckDocumentAvailabilityOptions): Promise<AvailabilityResponse> {
  const client = await getDocumentsClient({dataset, projectId})
  return client.request<AvailabilityResponse>({
    json: true,
    query: {excludeContent: 'true'},
    tag: 'documents-availability',
    url: client.getDataUrl('doc', documentIds.join(',')),
  })
}
