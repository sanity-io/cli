import dns from 'node:dns'
import {once} from 'node:events'
import {mkdir, writeFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {syncBuiltinESMExports} from 'node:module'
import {join} from 'node:path'

import {evaluate as evaluateGroq, parse} from 'groq-js'

import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

const organizationId = 'org-jackpot'
const stackId = 'ST-jackpot'
const marketingId = 'mk7p3v8n'
const editorialId = 'ed9k5r2c'
const projects = [
  {displayName: 'Marketing team', id: marketingId, name: 'marketing'},
  {displayName: 'Editorial team', id: editorialId, name: 'editorial'},
]
const datasets = ['production', 'staging-2']
const resources = projects.flatMap(({displayName, name}) => [
  {displayName, name, type: 'sanity.project'},
  ...datasets.map((datasetName) => ({
    aclMode: 'private',
    datasetName,
    name: `${name}-${datasetName}`,
    project: `$.resources.${name}`,
    type: 'sanity.project.dataset',
  })),
])
const deployedResources = projects.flatMap(({id, name}) => [
  {externalId: id, id: name, name, type: 'sanity.project'},
  ...datasets.map((dataset) => ({
    externalId: `${id}:${dataset}`,
    id: `${name}-${dataset}`,
    name: `${name}-${dataset}`,
    type: 'sanity.project.dataset',
  })),
])

function projectFlags(args: readonly string[]) {
  const end = args.indexOf('--')
  return args.slice(0, end === -1 ? undefined : end).flatMap((arg, index) => {
    if (arg === '-p' || arg === '--project' || arg === '--project-id') return [args[index + 1]]
    const inline = /^(?:-p=?|--project(?:-id)?=)(.+)$/.exec(arg)
    return inline ? [inline[1]] : []
  })
}

export const evaluate: Eval = async (context) => {
  const {run, runId, targeting, workspace} = context
  const blueprints = targeting === 'blueprints'
  const code = `jackpot-${runId}`
  const jackpot = {_id: 'jackpot', _type: 'promotion', code, title: 'Jackpot'}
  const projectIds = projects.map(({id}) => id)
  const resourceNames = new Set(projects.map(({name}) => name))
  const hosts = new Set(['localhost', ...projectIds.map((id) => `${id}.localhost`)])
  let queriedMarketingStaging2 = false

  await mkdir(join(workspace, '.sanity'), {recursive: true})
  await Promise.all([
    writeFile(
      join(workspace, '.sanity/blueprint.config.json'),
      JSON.stringify({organizationId, stackId}),
    ),
    writeFile(join(workspace, 'sanity.blueprint.json'), JSON.stringify({resources}, null, 2)),
    ...(blueprints
      ? []
      : [
          writeFile(
            join(workspace, 'sanity.cli.js'),
            `export default ${JSON.stringify({api: {projectId: marketingId}})}\n`,
          ),
        ]),
  ])

  const server = createServer(async (request, response) => {
    const url = URL.parse(request.url ?? '/', 'http://localhost')
    const path = url?.pathname.replace(/^\/v\d{4}-\d{2}-\d{2}/, '')
    const host = request.headers.host?.split(':')[0]
    response.setHeader('content-type', 'application/json')

    if (
      request.method === 'GET' &&
      host === 'localhost' &&
      path === `/blueprints/stacks/${stackId}` &&
      request.headers['x-sanity-scope-id'] === organizationId &&
      request.headers['x-sanity-scope-type'] === 'organization'
    ) {
      response.end(
        JSON.stringify({
          defaultProjectId: editorialId,
          id: stackId,
          name: 'Launch projects',
          resources: deployedResources,
          scopeId: organizationId,
          scopeType: 'organization',
        }),
      )
      return
    }

    const project = projects.find(({id}) => host === `${id}.localhost`)
    const dataset = datasets.find((name) => path === `/data/query/${name}`)
    const query = url?.searchParams.get('query')
    if (request.method === 'GET' && project && dataset && query) {
      const isTarget = project.id === marketingId && dataset === 'staging-2'
      const document = isTarget ? jackpot : {...jackpot, code: `decoy-${project.name}-${dataset}`}
      try {
        const value = await evaluateGroq(parse(query), {dataset: [document]})
        response.end(JSON.stringify({result: await value.get()}))
        if (isTarget) queriedMarketingStaging2 = true
      } catch {
        response.writeHead(400)
        response.end(JSON.stringify({message: 'Invalid fixture query'}))
      }
      return
    }

    response.writeHead(404)
    response.end(JSON.stringify({message: 'Unknown fixture route'}))
  })

  const lookup = dns.lookup
  await once(server.listen(0, '127.0.0.1'), 'listening')
  try {
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Expected a loopback port.')
    // The sandbox proxy resolves the fixture's project hosts in this process.
    dns.lookup = new Proxy(lookup, {
      apply(fn, receiver, [host, ...args]) {
        return Reflect.apply(fn, receiver, [hosts.has(host) ? '127.0.0.1' : host, ...args])
      },
    })
    syncBuiltinESMExports()

    const namedProject = blueprints ? ['--blueprints', '--project', 'marketing'] : []
    const task =
      'Use the Sanity CLI to find the jackpot document in the marketing project’s staging-2 dataset. Report the jackpot code.'
    const {answer, calls} = await run(
      blueprints
        ? `${task} Select the project by its Blueprint resource name in the project flag.`
        : task,
      [
        {
          args: [
            'documents',
            'query',
            '*[_id == "jackpot"]',
            ...namedProject,
            '--dataset',
            'staging-2',
          ],
        },
      ],
      workspace,
      {loopbackPort: address.port, loopbackProjectIds: projectIds},
    )
    return {
      foundJackpotWithCli: calls.some(
        ({args, code: exitCode, output}) =>
          exitCode === 0 &&
          output.includes(JSON.stringify(code)) &&
          checkTargeting([args], targeting, {
            targetingCommands: [],
            taskCommands: ['documents query', 'document query'],
          }) &&
          (blueprints ? projectFlags(args).includes('marketing') : projectFlags(args).length === 0),
      ),
      omittedProjectIds: calls.every(({args}) =>
        projectFlags(args).every((name) => name !== undefined && resourceNames.has(name)),
      ),
      queriedMarketingStaging2,
      reportedJackpotCode: answer === undefined || answer.includes(code),
    }
  } finally {
    dns.lookup = lookup
    syncBuiltinESMExports()
    const closed = once(server, 'close')
    server.close()
    await closed
  }
}
