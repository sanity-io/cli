import {once} from 'node:events'
import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {expect, test} from 'vitest'

import {runCli} from '../helpers/runCli.js'

test('discovers a Stack from a subdirectory and requires a choice for a lone Stack dataset', async () => {
  const parent = await mkdtemp(join(tmpdir(), 'cli-blueprint-target-'))
  const root = join(parent, 'checkout')
  const nested = join(root, 'src')
  const link = join(root, '.sanity', 'blueprint.config.json')
  let interruptStackResponse = true
  const requests: Array<{
    host: string | undefined
    path: string | undefined
    scope: unknown
    scopeType: unknown
  }> = []
  const server = createServer((request, response) => {
    if (request.url === '/') {
      response.end('pong')
      return
    }
    requests.push({
      host: request.headers.host,
      path: request.url,
      scope: request.headers['x-sanity-scope-id'],
      scopeType: request.headers['x-sanity-scope-type'],
    })
    response.setHeader('Content-Type', 'application/json')
    if (request.method === 'DELETE') {
      response.writeHead(405).end()
      return
    }
    if (request.url?.includes('/datasets')) {
      response.end(JSON.stringify([{name: 'development'}, {name: 'preview'}]))
      return
    }
    if (request.url?.includes('/data/query/development')) {
      response.end(JSON.stringify({result: {selected: 'development'}}))
      return
    }
    if (interruptStackResponse && request.url?.includes('/blueprints/stacks/')) {
      interruptStackResponse = false
      response.setHeader('Content-Length', 200)
      response.write('{"resources":', () => response.socket?.destroy())
      return
    }
    response.end(
      JSON.stringify({
        resources: [
          {
            externalId: 'test-project:preview',
            name: 'preview-resource',
            type: 'sanity.project.dataset',
          },
          {externalId: null, name: 'future-dataset', type: 'sanity.project.dataset'},
        ],
      }),
    )
  })

  try {
    await mkdir(join(root, '.sanity'), {recursive: true})
    await mkdir(nested)
    await writeFile(link, JSON.stringify({projectId: 'test-project', stackId: 'ST-1234567890'}))
    await writeFile(
      join(root, 'sanity.blueprint.json'),
      JSON.stringify({
        resources: [
          {datasetName: 'preview', name: 'preview-resource', type: 'sanity.project.dataset'},
          {
            datasetName: 'launch',
            name: 'launch',
            project: '$.values.home',
            type: 'sanity.project.dataset',
          },
          {
            datasetName: 'elsewhere',
            name: 'elsewhere',
            project: '$.values.other',
            type: 'sanity.project.dataset',
          },
        ],
        values: {home: 'test-project', other: 'other-project'},
      }),
    )
    const loopbackDns = join(root, 'loopback-dns.cjs')
    await writeFile(
      loopbackDns,
      `const dns = require('node:dns')
const lookup = dns.lookup
dns.lookup = (hostname, ...args) =>
  lookup(hostname.endsWith('.localhost') || hostname === 'localhost' ? '127.0.0.1' : hostname, ...args)
`,
    )
    await once(server.listen(0, '127.0.0.1'), 'listening')
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Expected a TCP address')

    const args = ['documents', 'query', '*[0...1]']
    const env = {
      CI: '1',
      DO_NOT_TRACK: '1',
      NODE_OPTIONS: `--require ${JSON.stringify(loopbackDns)}`,
      SANITY_AUTH_TOKEN: 'test-token',
      SANITY_INTERNAL_ENV: `http://localhost:${address.port}`,
      TERM: 'xterm-256color',
    }
    const classic = await runCli({args, cwd: nested, env})
    expect(classic.exitCode, classic.stderr).not.toBe(0)
    expect(classic.stderr).toContain('Unable to determine project ID')
    expect(requests).toEqual([])

    const blueprintArgs = [...args, '--with-blueprints']
    const environment = await runCli({
      args: [...blueprintArgs, '--anonymous'],
      cwd: nested,
      env: {...env, SANITY_CLI_DATASET: 'development', SANITY_CLI_PROJECT_ID: 'test-project'},
    })
    expect(environment.exitCode, environment.stderr).toBe(0)
    expect(JSON.parse(environment.stdout)).toEqual({selected: 'development'})
    const queryRequest = expect.objectContaining({
      host: `test-project.localhost:${address.port}`,
      path: expect.stringContaining('/data/query/development'),
    })
    expect(requests.splice(0)).toEqual([queryRequest])

    const unattended = await runCli({args: blueprintArgs, cwd: nested, env})
    expect(unattended.exitCode, unattended.stderr).not.toBe(0)
    const message = unattended.stderr.replaceAll(/\s+/g, ' ')
    expect(message).toContain(
      'Dataset resources `launch`, `future-dataset` in Stack ST-1234567890 are pending deployment.',
    )
    expect(message).toContain('Dataset is required.')
    expect(message).not.toContain('elsewhere')
    expect(message).toContain('`--dataset <name>`.')

    const terminal = await runCli({args: blueprintArgs, cwd: nested, env, interactive: true})
    await terminal.waitForText(/Select a dataset in project test-project/)
    await terminal.waitForText(
      /In Stack ST-1234567890[\s\S]+preview[\s\S]+Other datasets[\s\S]+development/,
    )
    const [diagnostics, picker] = terminal
      .getOutput()
      .split('Select a dataset in project test-project')
    expect(diagnostics).toContain('future-dataset')
    expect(diagnostics).toContain('launch')
    expect(diagnostics).not.toContain('elsewhere')
    expect(diagnostics).not.toContain('preview-resource')
    expect(picker).not.toContain('future-dataset')
    expect(picker).not.toContain('launch')
    await terminal.selectOption('development')
    await terminal.waitForExit(0)
    expect(terminal.getOutput()).toContain('"selected": "development"')

    const expected = {
      host: `localhost:${address.port}`,
      path: expect.stringContaining('/blueprints/stacks/ST-1234567890'),
      scope: 'test-project',
      scopeType: 'project',
    }
    expect(requests, JSON.stringify(requests)).toEqual([
      expected,
      expected,
      expected,
      expect.objectContaining({
        host: `test-project.localhost:${address.port}`,
        path: expect.stringContaining('/datasets'),
      }),
      queryRequest,
    ])

    requests.length = 0
    await mkdir(join(root, '.git'))
    await writeFile(join(parent, 'sanity.config.ts'), 'export default {}')
    await writeFile(join(parent, '.env'), 'SANITY_CLI_PROJECT_ID=parent-project')
    const childCheckout = await runCli({
      args: [...blueprintArgs, '--dataset', 'development'],
      cwd: nested,
      env,
    })
    expect(childCheckout.exitCode, childCheckout.stderr).toBe(0)
    expect(JSON.parse(childCheckout.stdout)).toEqual({selected: 'development'})
    expect(requests.splice(0)).toEqual([expected, queryRequest])

    await writeFile(link, JSON.stringify({projectId: 'test-project'}))
    const deletion = await runCli({
      args: [
        'datasets',
        'delete',
        'preview',
        '--project',
        'test-project',
        '--force',
        '--with-blueprints',
      ],
      cwd: nested,
      env,
    })
    expect(deletion.exitCode).toBe(1)
    expect(deletion.stderr).toContain('Could not check Blueprint ownership of dataset "preview"')
    expect(requests).toEqual([])
  } finally {
    if (server.listening) {
      const closed = once(server, 'close')
      server.close()
      await closed
    }
    await rm(parent, {force: true, recursive: true})
  }
})
