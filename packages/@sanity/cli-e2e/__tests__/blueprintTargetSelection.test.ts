import {once} from 'node:events'
import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {expect, test} from 'vitest'

import {runCli} from '../helpers/runCli.js'

test('resolves targets in a checkout with both Studio config and a Stack link', async () => {
  const root = await mkdtemp(join(tmpdir(), 'cli-blueprint-target-'))
  const nested = join(root, 'src')
  const requests: Array<{
    host: string | undefined
    path: string | undefined
    scope: unknown
    scopeType: unknown
  }> = []
  let functionsOnly = false
  const server = createServer((request, response) => {
    if (request.url === '/') {
      response.end('pong')
      return
    }
    requests.push({
      host: request.headers.host?.split(':')[0],
      path: request.url,
      scope: request.headers['x-sanity-scope-id'],
      scopeType: request.headers['x-sanity-scope-type'],
    })
    response.setHeader('Content-Type', 'application/json')
    if (request.url?.includes('/projects/editorial')) {
      response.writeHead(404)
      response.end(JSON.stringify({message: 'Project not found'}))
      return
    }
    if (request.url?.split('?')[0].endsWith('/datasets')) {
      response.end(JSON.stringify([{name: 'archive'}, {name: 'preview'}, {name: 'production'}]))
      return
    }
    if (request.url?.includes('/data/query/')) {
      response.end(JSON.stringify({result: []}))
      return
    }
    response.end(
      JSON.stringify({
        defaultProjectId: 'test-project',
        resources: functionsOnly
          ? [{externalId: 'fn-example', type: 'sanity.function.document'}]
          : [
              {externalId: 'test-project', name: 'editorial', type: 'sanity.project'},
              {externalId: 'test-project:preview', type: 'sanity.project.dataset'},
              {externalId: 'test-project:production', type: 'sanity.project.dataset'},
              {externalId: null, name: 'future-dataset', type: 'sanity.project.dataset'},
            ],
      }),
    )
  })

  try {
    await mkdir(nested)
    await writeFile(
      join(root, 'sanity.cli.ts'),
      'export default {api: {projectId: "studio-project", dataset: "classic"}}\n',
    )
    const loopbackLookup = join(root, 'loopback.cjs')
    await writeFile(
      loopbackLookup,
      `const dns = require('node:dns')
const lookup = dns.lookup
dns.lookup = (hostname, ...args) => {
  const host = ['blueprints.test', 'test-project.blueprints.test', 'studio-project.blueprints.test'].includes(hostname)
    ? '127.0.0.1'
    : hostname
  return lookup(host, ...args)
}
require('node:module').syncBuiltinESMExports()
`,
    )
    await once(server.listen(0, '127.0.0.1'), 'listening')
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Expected a TCP address')

    const args = ['documents', 'query', '*[0...1]']
    const env = {
      CI: '1',
      DO_NOT_TRACK: '1',
      NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require=${JSON.stringify(loopbackLookup)}`]
        .filter(Boolean)
        .join(' '),
      SANITY_AUTH_TOKEN: 'test-token',
      SANITY_CLI_BLUEPRINTS_ENABLED: 'false',
      SANITY_INTERNAL_ENV: `http://blueprints.test:${address.port}`,
      TERM: 'xterm-256color',
    }
    const deleteArgs = ['datasets', 'delete', 'preview', '--project', 'test-project', '--force']
    const blockedDelete = await runCli({args: [...deleteArgs, '--blueprints'], cwd: nested, env})
    expect(blockedDelete.exitCode).toBe(2)
    const blockedDeleteMessage = blockedDelete.stderr
      .replaceAll(/\s*[›»]\s*/g, ' ')
      .replaceAll(/\s+/g, ' ')
    expect(blockedDeleteMessage).toContain(
      'No Blueprint found. Run this command from a Blueprint directory',
    )
    expect(requests).toEqual([])

    const blockedQuery = await runCli({
      args,
      cwd: nested,
      env: {...env, SANITY_CLI_BLUEPRINTS_ENABLED: 'true'},
    })
    expect(blockedQuery.exitCode).toBe(2)
    expect(blockedQuery.stderr).toContain('No Blueprint found.')
    expect(requests).toEqual([])

    const blockedSchemaList = await runCli({
      args: ['schemas', 'list', '--blueprints', '--json'],
      cwd: nested,
      env,
    })
    expect(blockedSchemaList.exitCode).toBe(2)
    expect(JSON.parse(blockedSchemaList.stdout)).toMatchObject({
      error: {message: expect.stringContaining('No Blueprint found.')},
    })
    expect(requests).toEqual([])

    await mkdir(join(root, '.sanity'))
    await writeFile(
      join(root, '.sanity', 'blueprint.config.json'),
      JSON.stringify({projectId: 'test-project', stackId: 'ST-1234567890'}),
    )

    for (const modeFlags of [[], ['--no-blueprints']]) {
      const classic = await runCli({args: [...args, ...modeFlags], cwd: nested, env})
      expect(classic.exitCode, classic.stderr).toBe(0)
      expect(JSON.parse(classic.stdout)).toEqual([])
      expect(requests.splice(0)).toEqual([
        expect.objectContaining({
          host: 'studio-project.blueprints.test',
          path: expect.stringContaining('/data/query/classic'),
        }),
      ])
    }

    const stackLookup = {
      host: 'blueprints.test',
      path: expect.stringContaining('/blueprints/stacks/ST-1234567890'),
      scope: 'test-project',
      scopeType: 'project',
    }
    const blueprintArgs = [...args, '--blueprints']
    const linked = await runCli({
      args: [...blueprintArgs, '--dataset', 'preview'],
      cwd: nested,
      env,
    })
    expect(linked.exitCode, linked.stderr).toBe(0)
    expect(requests.splice(0)).toEqual([
      stackLookup,
      expect.objectContaining({
        host: 'test-project.blueprints.test',
        path: expect.stringContaining('/data/query/preview'),
      }),
    ])

    const explicit = await runCli({
      args: [...blueprintArgs, '--project', 'studio-project', '--dataset', 'explicit'],
      cwd: nested,
      env,
    })
    expect(explicit.exitCode, explicit.stderr).toBe(0)
    expect(requests.splice(0)).toEqual([
      expect.objectContaining({
        host: 'blueprints.test',
        path: expect.stringContaining('/blueprints/stacks/ST-1234567890'),
      }),
      expect.objectContaining({
        host: 'studio-project.blueprints.test',
        path: expect.stringContaining('/data/query/explicit'),
      }),
    ])

    const anonymous = await runCli({
      args: [...blueprintArgs, '--anonymous', '--project', 'studio-project', '--dataset', 'public'],
      cwd: nested,
      env: {...env, SANITY_AUTH_TOKEN: ''},
    })
    expect(anonymous.exitCode, anonymous.stderr).toBe(0)
    expect(requests.splice(0)).toEqual([
      expect.objectContaining({
        host: 'studio-project.blueprints.test',
        path: expect.stringContaining('/data/query/public'),
      }),
    ])

    const named = await runCli({
      args: [...blueprintArgs, '--project', 'editorial', '--dataset', 'preview'],
      cwd: nested,
      env,
    })
    expect(named.exitCode, named.stderr).toBe(0)
    expect(requests.splice(0)).toEqual([
      expect.objectContaining({
        host: 'blueprints.test',
        path: expect.stringContaining('/blueprints/stacks/ST-1234567890'),
      }),
      expect.objectContaining({
        host: 'blueprints.test',
        path: expect.stringContaining('/projects/editorial'),
      }),
      expect.objectContaining({
        host: 'test-project.blueprints.test',
        path: expect.stringContaining('/data/query/preview'),
      }),
    ])

    const unattended = await runCli({args: blueprintArgs, cwd: nested, env})
    expect(unattended.exitCode, unattended.stderr).toBe(2)
    const message = unattended.stderr.replaceAll(/\s+/g, ' ')
    expect(message).toContain('Multiple deployed datasets match the linked Stack.')
    expect(message).toContain('`--dataset <name>`.')

    const terminal = await runCli({args: blueprintArgs, cwd: nested, env, interactive: true})
    await terminal.waitForText(/Select the dataset name/)
    await terminal.waitForText(/preview/)
    await terminal.waitForText(/production/)
    await terminal.waitForText(/archive/)
    const choices = terminal.getOutput()
    expect(choices.indexOf('archive')).toBeGreaterThan(choices.indexOf('production'))
    expect(choices).not.toContain('future-dataset')
    await terminal.selectOption(/\barchive\b/)
    await terminal.waitForExit(0)

    expect(requests.splice(0)).toEqual([
      stackLookup,
      stackLookup,
      expect.objectContaining({
        host: 'test-project.blueprints.test',
        path: expect.stringContaining('/datasets'),
      }),
      expect.objectContaining({
        host: 'test-project.blueprints.test',
        path: expect.stringContaining('/data/query/archive'),
      }),
    ])

    functionsOnly = true
    for (const command of [
      ['datasets', 'list'],
      ['cors', 'list'],
      [...args, '--dataset', 'preview'],
    ]) {
      const missingProject = await runCli({
        args: [...command, '--blueprints'],
        cwd: nested,
        env,
      })
      expect(missingProject.exitCode, missingProject.stderr).toBe(2)
      const message = missingProject.stderr.replaceAll(/\s+/g, ' ')
      expect(message).toContain('No deployed project found in the linked Stack.')
      expect(message).toContain('`--project <project-id>`')
      expect(requests.splice(0)).toEqual([stackLookup])
    }

    const classicRetry = await runCli({args: [...args, '--no-blueprints'], cwd: nested, env})
    expect(classicRetry.exitCode, classicRetry.stderr).toBe(0)
    expect(requests.splice(0)).toEqual([
      expect.objectContaining({
        host: 'studio-project.blueprints.test',
        path: expect.stringContaining('/data/query/classic'),
      }),
    ])

    for (const writeArgs of [['datasets', 'create'], deleteArgs]) {
      const blocked = await runCli({args: [...writeArgs, '--blueprints'], cwd: nested, env})
      expect(blocked.exitCode, blocked.stderr).toBe(2)
      expect(blocked.stderr).toContain('`--no-blueprints`')
      expect(requests).toEqual([])
    }

    const retry = await runCli({args: [...deleteArgs, '--no-blueprints'], cwd: nested, env})
    expect(retry.exitCode, retry.stderr).toBe(0)
    expect(retry.stdout).toContain('Dataset deleted')
    expect(retry.stderr.replaceAll(/\s*[›»]\s*/g, ' ').replaceAll(/\s+/g, ' ')).toContain(
      'Deleting dataset "preview" in project "test-project"',
    )
    expect(requests).toEqual([
      expect.objectContaining({path: expect.stringContaining('/datasets/preview')}),
    ])

    requests.length = 0
    const unlinked = join(nested, 'unlinked')
    await mkdir(unlinked)
    await writeFile(join(unlinked, 'sanity.blueprint.ts'), 'export default {resources: []}\n')
    const missingProject = await runCli({
      args: ['datasets', 'list', '--blueprints'],
      cwd: unlinked,
      env,
    })
    expect(missingProject.exitCode).toBe(2)
    expect(missingProject.stderr).toContain('--project <project-id>')
    expect(requests).toEqual([])

    const explicitInUnlinked = await runCli({
      args: [...blueprintArgs, '--project', 'studio-project', '--dataset', 'explicit'],
      cwd: unlinked,
      env,
    })
    expect(explicitInUnlinked.exitCode, explicitInUnlinked.stderr).toBe(0)
    expect(requests).toEqual([
      expect.objectContaining({
        host: 'studio-project.blueprints.test',
        path: expect.stringContaining('/data/query/explicit'),
      }),
    ])

    requests.length = 0
    await writeFile(join(root, '.sanity', 'blueprint.config.json'), '{invalid')
    const brokenLink = await runCli({
      args: ['datasets', 'list', '--blueprints'],
      cwd: nested,
      env,
    })
    expect(brokenLink.exitCode).toBe(2)
    expect(brokenLink.stderr).toContain(join('..', '.sanity', 'blueprint.config.json'))
    const brokenLinkMessage = brokenLink.stderr
      .replaceAll(/\s*[›»]\s*/g, ' ')
      .replaceAll(/\s+/g, ' ')
    expect(brokenLinkMessage).toContain('contains invalid JSON')
    expect(requests).toEqual([])

    await writeFile(
      join(root, '.env'),
      'SANITY_CLI_PROJECT_ID=studio-project\nSANITY_CLI_DATASET=file-preview\n',
    )
    const fromFile = await runCli({args: blueprintArgs, cwd: nested, env})
    expect(fromFile.exitCode, fromFile.stderr).toBe(0)
    expect(requests.splice(0)).toEqual([
      expect.objectContaining({
        host: 'studio-project.blueprints.test',
        path: expect.stringContaining('/data/query/file-preview'),
      }),
    ])

    const fromShellAndFlag = await runCli({
      args: [...args, '--project', 'test-project'],
      cwd: nested,
      env: {...env, SANITY_CLI_DATASET: 'shell-preview'},
    })
    expect(fromShellAndFlag.exitCode, fromShellAndFlag.stderr).toBe(0)
    expect(requests).toEqual([
      expect.objectContaining({
        host: 'test-project.blueprints.test',
        path: expect.stringContaining('/data/query/shell-preview'),
      }),
    ])
  } finally {
    if (server.listening) {
      const closed = once(server, 'close')
      server.close()
      await closed
    }
    await rm(root, {force: true, recursive: true})
  }
}, 90_000)
