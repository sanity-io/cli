// A small Content Lake stand-in for the dataset eval. It lives outside the agent's workspace.
import {randomUUID} from 'node:crypto'
import {readFileSync, writeFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {gunzipSync} from 'node:zlib'

// The installed CLI declares groq-js, so the sidecar uses the same module for queries.
import {evaluate, parse} from 'groq-js'

const {datasets, project, stack} = JSON.parse(readFileSync('/root/fixture.json', 'utf8'))
const collections = new Map(
  Object.entries(datasets).map(([name, documents]) => [
    name,
    new Map(documents.map((document) => [document._id, document])),
  ]),
)
const save = () =>
  writeFileSync(
    '/root/state.json',
    JSON.stringify({
      datasets: Object.fromEntries(
        [...collections].map(([name, docs]) => [name, [...docs.values()]]),
      ),
      stack: Object.keys(datasets),
    }),
  )

save()
createServer(async (request, response) => {
  const url = new URL(request.url, 'http://fixture.test')
  const method = request.method
  const respond = (data, code = 200) => {
    response.writeHead(code, {'content-type': 'application/json'})
    response.end(JSON.stringify(data))
  }
  const error = (description, statusCode = 400) =>
    respond({error: description, message: description, statusCode}, statusCode)

  if (method === 'GET') {
    if (url.pathname === '/') return respond({ok: true})
    if (url.pathname.endsWith('/users/me')) {
      return respond({displayName: 'Alex', id: 'eval-user', role: 'editor'})
    }
    if (url.pathname.endsWith(`/blueprints/stacks/${stack}`)) {
      return respond({
        resources: Object.keys(datasets).map((name) => ({
          externalId: `${project}:${name}`,
          name,
          type: 'sanity.project.dataset',
        })),
      })
    }
    if (url.pathname.endsWith(`/projects/${project}`)) {
      return respond({displayName: 'Editorial workspace', id: project})
    }
    if (url.pathname.endsWith('/datasets')) {
      return respond([...collections.keys()].map((name) => ({aclMode: 'private', name})))
    }
    if (url.pathname.endsWith('/datasetAliases')) return respond([])
  }

  const match = url.pathname.match(/\/data\/(query|mutate)\/([\w-]+)$/)
  if (!match || !collections.has(match[2])) {
    return error(`No fixture endpoint for ${method} ${url.pathname}`, 404)
  }
  const [, action, dataset] = match
  const collection = collections.get(dataset)
  if (action === 'query') {
    if (method !== 'GET') return error('Fixture queries require GET', 405)
    try {
      const tree = parse(url.searchParams.get('query') ?? '')
      const params = Object.fromEntries(
        [...url.searchParams].flatMap(([name, value]) =>
          name.startsWith('$') ? [[name.slice(1), JSON.parse(value)]] : [],
        ),
      )
      const result = await evaluate(tree, {dataset: [...collection.values()], params})
      return respond({result: await result.get()})
    } catch {
      return error('Invalid GROQ query')
    }
  }
  if (method !== 'POST') return error('Expected POST', 405)

  try {
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    const body = Buffer.concat(chunks)
    const decoded = request.headers['content-encoding'] === 'gzip' ? gunzipSync(body) : body
    const {mutations} = JSON.parse(decoded.toString())
    const working = new Map(collection)
    const results = []
    for (const mutation of mutations) {
      const document = mutation.create ?? mutation.createIfNotExists ?? mutation.createOrReplace
      if (!document) return error('Fixture supports document creation and replacement only')
      const id = document._id ?? randomUUID()
      if (mutation.create && working.has(id)) return error('Document already exists', 409)
      if (!mutation.createIfNotExists || !working.has(id)) working.set(id, {...document, _id: id})
      results.push({id, operation: 'create'})
    }
    collections.set(dataset, working)
    save()
    return respond({results, transactionId: randomUUID()})
  } catch {
    return error('Invalid mutation payload')
  }
}).listen(3939, '127.0.0.1')
