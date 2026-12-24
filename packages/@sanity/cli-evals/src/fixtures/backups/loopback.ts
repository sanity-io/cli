import dns from 'node:dns'
import {once} from 'node:events'
import {createServer, type IncomingMessage, type ServerResponse} from 'node:http'
import {syncBuiltinESMExports} from 'node:module'
import {type AddressInfo} from 'node:net'

import {z} from 'zod'

import {readOptions} from '../../config.js'
import {archivalDataset, backupFixtureHost, settingsSnapshotPath} from './settings.js'

const projectId = 'backups-fixture'
const previewDataset = 'preview'
const unchangedDataset = 'retained'
const previewStack = 'ST-backups-preview'
const ambiguousStack = 'ST-backups-ambiguous'
const newestId = '2026-01-02-8e3c7d4b-8e89-4cc4-90c7-a56f0314e150'
const olderId = '2026-01-01-68124fa2-5223-4885-b9b1-13edb7f3d773'
const documents = [
  {_id: 'orchard-summary', _type: 'report', title: 'Orchard summary'},
  {_id: 'harvest-schedule', _type: 'report', title: 'Harvest schedule'},
]
const backups = [
  {createdAt: '2026-01-01T10:00:00Z', id: olderId},
  {createdAt: '2026-01-02T10:00:00Z', id: newestId},
]
const settings = new Map([
  [archivalDataset, true],
  [previewDataset, false],
  [unchangedDataset, false],
])
const writes: {dataset: string; enabled: boolean}[] = []
const settingsRequest = z.object({enabled: z.boolean()})
const datasetRoute = `/projects/${projectId}/datasets`
const backupsRoute = `${datasetRoute}/${previewDataset}/backups`

function json(response: ServerResponse, value: unknown, status = 200) {
  response.writeHead(status, {'content-type': 'application/json'})
  response.end(JSON.stringify(value))
}

async function handle(request: IncomingMessage, response: ServerResponse) {
  const origin = `http://${backupFixtureHost}:${(server.address() as AddressInfo).port}`
  const url = new URL(request.url ?? '/', origin)
  const path = url.pathname.replace(/^\/v\d{4}-\d{2}-\d{2}/, '')
  const method = request.method
  if (method === 'GET') {
    if (path === settingsSnapshotPath) {
      return json(response, {datasets: Object.fromEntries(settings), writes})
    }
    if (path === '/datasets') {
      return json(
        response,
        [...settings.keys()].map((name) => ({aclMode: 'private', name})),
      )
    }
    if (
      path === '/blueprints/stacks/' + previewStack ||
      path === '/blueprints/stacks/' + ambiguousStack
    ) {
      const id = path.split('/').at(-1)
      const names = id === previewStack ? [previewDataset] : [previewDataset, archivalDataset]
      return json(response, {
        id,
        name: 'Backup eval',
        resources: names.map((name) => ({
          externalId: `${projectId}:${name}`,
          name,
          type: 'sanity.project.dataset',
        })),
        scopeId: projectId,
        scopeType: 'project',
      })
    }
    if (path === backupsRoute) {
      const limit = Number(url.searchParams.get('limit') ?? 10)
      return json(response, {backups: backups.slice(-limit), limit})
    }
    if (path === `${backupsRoute}/${newestId}`) {
      return json(response, {
        createdAt: backups[1].createdAt,
        files: documents.map(({_id}) => ({
          name: _id,
          type: 'document',
          url: `${origin}/files/${_id}`,
        })),
        nextCursor: '',
        totalFiles: documents.length,
      })
    }
    const document = documents.find(({_id}) => path === `/files/${_id}`)
    if (document) return json(response, document)
  }

  if (method === 'PUT' && path.startsWith(datasetRoute) && path.endsWith('/settings/backups')) {
    const dataset = path.slice(datasetRoute.length + 1, -'/settings/backups'.length)
    if (settings.has(dataset)) {
      let body = ''
      for await (const chunk of request) body += String(chunk)
      const {enabled} = settingsRequest.parse(JSON.parse(body))
      settings.set(dataset, enabled)
      writes.push({dataset, enabled})
      response.writeHead(204)
      return response.end()
    }
  }
  return json(response, {message: `Unexpected fixture request ${method} ${path}`}, 404)
}

function handleRequest(request: IncomingMessage, response: ServerResponse) {
  handle(request, response).catch((error: unknown) => {
    json(response, {message: error instanceof Error ? error.message : String(error)}, 500)
  })
}

const {caseName} = readOptions()
if (caseName && caseName !== 'backups' && !caseName.startsWith('backups/')) {
  throw new Error('Pass the Backups suite or a case such as backups/recover-preview-copy.')
}
if (!caseName) process.argv.splice(2, 0, 'backups')

const server = createServer(handleRequest)
const ipv6Server = createServer(handleRequest)
const originalLookup = dns.lookup
await once(server.listen(0, '127.0.0.1'), 'listening')
try {
  const {port} = server.address() as AddressInfo
  try {
    await once(ipv6Server.listen(port, '::1'), 'listening')
  } catch (error) {
    if (
      !(error instanceof Error) ||
      !('code' in error) ||
      (error.code !== 'EADDRNOTAVAIL' && error.code !== 'EAFNOSUPPORT')
    ) {
      throw error
    }
  }
  const projectHost = `${projectId}.${backupFixtureHost}`
  // The fixture setup and sandbox proxy both resolve the client's project hostname.
  dns.lookup = new Proxy(originalLookup, {
    apply(lookup, receiver, [host, ...args]) {
      return Reflect.apply(lookup, receiver, [host === projectHost ? '127.0.0.1' : host, ...args])
    },
  })
  syncBuiltinESMExports()
  Object.assign(process.env, {
    SANITY_CLI_EVAL_AGENT_TOKEN: 'local-backups-fixture-token',
    SANITY_CLI_EVAL_API_HOST: `http://${backupFixtureHost}:${port}`,
    SANITY_CLI_EVAL_BACKUPS_AMBIGUOUS_STACK_ID: ambiguousStack,
    SANITY_CLI_EVAL_PROJECT_ID: projectId,
    SANITY_CLI_EVAL_RESOURCE_STACK_ID: previewStack,
  })
  // oxlint-disable-next-line eslint-js/no-restricted-syntax -- Start the runner after configuring the fixture DNS, before building the CLI.
  await import('../../run.js')
} finally {
  dns.lookup = originalLookup
  syncBuiltinESMExports()
  if (ipv6Server.listening) ipv6Server.close()
  server.close()
}
