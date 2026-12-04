import {once} from 'node:events'
import {createServer} from 'node:http'

export const projectId = 'abc123'
export const dataset = 'production'
export const apiLog = []
export const responses = new Map([
  ['GET /datasets', [{aclMode: 'public', name: dataset}]],
  ['GET /features', ['privateDataset']],
  [
    'GET /projects',
    [{createdAt: '2026-01-01T00:00:00Z', displayName: 'Benchmark', id: projectId, members: []}],
  ],
  [
    'GET /users/me',
    {email: 'bench@example.com', id: 'bench-user', name: 'Bench User', provider: 'google'},
  ],
  [
    `GET /projects/${projectId}`,
    {createdAt: '2026-01-01T00:00:00Z', displayName: 'Benchmark', id: projectId, members: []},
  ],
  [`PATCH /projects/${projectId}`, {id: projectId}],
])

export async function startApi() {
  const api = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost')
    const key = `${req.method} ${url.pathname.replace(/^\/v\d{4}-\d{2}-\d{2}\//, '/').replace(/^\/v\d+(\.\d+)?\//, '/')}`
    const body = responses.get(key)
    apiLog.push({
      host: req.headers.host,
      key,
      search: url.search,
      status: body ? 200 : 404,
      t: Date.now(),
    })
    res.writeHead(body ? 200 : 404, {'content-type': 'application/json'})
    res.end(JSON.stringify(body ?? {message: `Unexpected fixture request ${key}`}))
  })
  api.listen(0, '127.0.0.1')
  await once(api, 'listening')
  return {api, apiUrl: `http://localhost:${api.address().port}`}
}
