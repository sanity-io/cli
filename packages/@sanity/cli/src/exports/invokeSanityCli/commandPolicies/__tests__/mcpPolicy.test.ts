import {describe, expect, test} from 'vitest'

import {mcpPolicy} from '../mcpPolicy.js'

function validate(
  commandId: string,
  invocation: {args?: Record<string, unknown>; flags?: Record<string, unknown>},
): boolean {
  const policy = mcpPolicy[commandId]
  if (!policy) throw new Error(`No policy for ${commandId}`)
  return policy.validate({args: invocation.args ?? {}, flags: invocation.flags ?? {}})
}

function denialReason(endpoint: unknown, flags: Record<string, unknown> = {}): string | undefined {
  const policy = mcpPolicy.api
  if (policy?.kind !== 'conditional') throw new Error('api policy is not conditional')
  return policy.denialReason?.({args: {endpoint}, flags})
}

describe('mcpPolicy media:import', () => {
  test('is conditional rather than an outright deny', () => {
    expect(mcpPolicy['media:import']?.kind).toBe('conditional')
  })

  test('allows an https URL source', () => {
    expect(validate('media:import', {args: {source: 'https://example.com/hero.png'}})).toBe(true)
  })

  // The policy only decides whether the command reads from the host. An http
  // URL does not, so it passes here and the command rejects the protocol.
  test('allows an http URL source, which the command rejects on its own', () => {
    expect(validate('media:import', {args: {source: 'http://example.com/hero.png'}})).toBe(true)
  })

  test.each([
    ['a relative directory', './products'],
    ['a bare directory name', 'products'],
    ['an archive', 'gallery.tar.gz'],
    ['an absolute path', '/srv/media'],
    ['a Windows path', String.raw`C:\media`],
    ['a file: URL', 'file:///srv/media/hero.png'],
  ])('refuses %s, which would read from the host', (_label, source) => {
    expect(validate('media:import', {args: {source}})).toBe(false)
  })

  test('refuses a missing source', () => {
    expect(validate('media:import', {args: {}})).toBe(false)
  })

  test('refuses --replace-aspects even alongside a URL source', () => {
    expect(
      validate('media:import', {
        args: {source: 'https://example.com/hero.png'},
        flags: {'replace-aspects': true},
      }),
    ).toBe(false)
  })

  test('allows the aspect and filename flags with a URL source', () => {
    expect(
      validate('media:import', {
        args: {source: 'https://example.com/hero.png'},
        flags: {aspect: ['department=Brand'], filename: 'hero.png'},
      }),
    ).toBe(true)
  })
})

describe('mcpPolicy context sources and documents', () => {
  test.each([
    ['a website', {url: 'https://example.com'}],
    ['a dataset', {dataset: 'production', 'project-id': 'abc123', query: '*'}],
  ])('allows adding %s source', (_label, flags) => {
    expect(validate('context:sources:create', {flags})).toBe(true)
  })

  test.each([
    ['a local file', {file: './handbook.pdf'}],
    ['text from a local file', {text: './notes.md'}],
    ['text from stdin', {text: '-'}],
  ])('refuses adding a source from %s', (_label, flags) => {
    expect(validate('context:sources:create', {flags})).toBe(false)
  })

  test('refuses uploads, which always read a local file', () => {
    expect(mcpPolicy['context:sources:upload']?.kind).toBe('deny')
  })

  test('refuses watching a sync, which has no deadline', () => {
    expect(validate('context:sources:sync', {flags: {watch: false}})).toBe(true)
    expect(validate('context:sources:sync', {flags: {watch: true}})).toBe(false)
  })

  test('refuses writing document content to a local file', () => {
    expect(validate('context:documents:content', {flags: {format: 'markdown'}})).toBe(true)
    expect(validate('context:documents:content', {flags: {output: 'out.md'}})).toBe(false)
  })

  test('refuses raw document bytes, which bypass the output capture', () => {
    expect(validate('context:documents:content', {flags: {format: 'json'}})).toBe(true)
    expect(validate('context:documents:content', {flags: {format: 'raw'}})).toBe(false)
  })
})

describe('mcpPolicy organization logos', () => {
  test('refuses a logo file on create and update, which reads from the host', () => {
    expect(validate('organizations:create', {flags: {logo: './logo.png', name: 'Acme'}})).toBe(
      false,
    )
    expect(validate('organizations:update', {flags: {logo: './logo.png'}})).toBe(false)
  })

  test('allows removing the logo, and changes that read no file', () => {
    expect(validate('organizations:update', {flags: {logo: ''}})).toBe(true)
    expect(validate('organizations:update', {flags: {name: 'Acme'}})).toBe(true)
    expect(validate('organizations:create', {flags: {name: 'Acme'}})).toBe(true)
  })
})

describe('mcpPolicy project logos', () => {
  test('refuses a logo file on create, which reads from the host', () => {
    expect(validate('projects:create', {flags: {logo: './logo.png'}})).toBe(false)
  })

  test('allows creating a project without a logo', () => {
    expect(validate('projects:create', {flags: {organization: 'acme'}})).toBe(true)
  })
})

describe('mcpPolicy api access changes', () => {
  test.each([
    ['users:invite', 'invitations/project/abc123', 'POST'],
    ['tokens:create', 'access/project/abc123/robots', 'POST'],
    ['tokens:delete', 'access/project/abc123/robots/robot1', 'DELETE'],
    ['tokens:list', 'access/project/abc123/robots', 'GET'],
    ['tokens:rotate', 'access/robots/me/rotate', 'POST'],
    ['telemetry:enable', 'users/me/consents/telemetry/status/granted', 'PUT'],
    ['telemetry:disable', 'users/me/consents/telemetry/status/denied', 'PUT'],
  ])('applies the %s policy to the equivalent API request', (command, endpoint, method) => {
    expect(mcpPolicy[command]?.kind).toBe('deny')
    expect(validate('api', {args: {endpoint}, flags: {method}})).toBe(false)
  })

  test.each([
    'invitations/project/abc123',
    'v1/invitations/project/abc123',
    'https://api.sanity.io/v2021-06-07/invitations/project/abc123',
    'vX/access/project/abc123/invites',
    'v2025-07-11/access/project/abc123/invites',
    'access/organization/org1/roles',
    'access/organization/org1/users/roles/default',
    'https://api.sanity.io/v2025-07-11/access/project/abc123/users/u1/roles/editor',
    'access/project/abc123/requests/req1/accept',
    'projects/abc123/grants/u1',
    'projects/abc123/permissionResources',
    'projects/abc123/permissionResourceSchemas',
    'organizations/org1/acl/u1',
    'organizations/org1/invites',
    'projects/abc123/datasets/production/acl',
  ])('refuses access changes through %s and directs users to Manage', (endpoint) => {
    const flags = {method: 'PUT'}
    expect(validate('api', {args: {endpoint}, flags})).toBe(false)
    expect(denialReason(endpoint, flags)).toContain('https://www.sanity.io/manage')
  })

  test.each([{field: ['email=example@example.com']}, {'raw-field': ['role=viewer']}])(
    'refuses an access mutation when fields imply POST',
    (flags) => {
      const endpoint = 'access/project/abc123/invites'
      expect(validate('api', {args: {endpoint}, flags})).toBe(false)
      expect(denialReason(endpoint, flags)).toContain('sanity users invite')
    },
  )

  test('checks access paths populated from CLI flags', () => {
    const endpoint = 'access/project/{projectId}/{dataset}'
    const flags = {dataset: 'invites', method: 'POST', project: 'abc123'}
    expect(validate('api', {args: {endpoint}, flags})).toBe(false)
  })

  test('refuses method override headers on membership reads', () => {
    const endpoint = 'access/project/abc123/roles'
    const flags = {header: ['X-HTTP-Method-Override: POST'], method: 'GET'}
    expect(validate('api', {args: {endpoint}, flags})).toBe(false)
  })

  test.each([{}, {method: 'head'}, {field: ['limit=10'], method: 'GET'}])(
    'allows read-only membership queries',
    (flags) => {
      const endpoint = 'access/project/abc123/users'
      expect(validate('api', {args: {endpoint}, flags})).toBe(true)
      expect(denialReason(endpoint, flags)).toBeUndefined()
    },
  )

  test.each([
    'data/mutate/production',
    'data/mutate/invitations',
    'v1/data/mutate/invitations',
    'https://abc123.api.sanity.io/v1/data/mutate/invitations',
    'projects/abc123/datasets/invitations',
  ])('allows writes unrelated to access management through %s', (endpoint) => {
    const flags = {method: 'POST'}
    expect(validate('api', {args: {endpoint}, flags})).toBe(true)
    expect(denialReason(endpoint, flags)).toBeUndefined()
  })

  test('allows reading permission resources', () => {
    const endpoint = 'projects/abc123/permissionResources'
    const flags = {method: 'GET'}
    expect(validate('api', {args: {endpoint}, flags})).toBe(true)
    expect(denialReason(endpoint, flags)).toBeUndefined()
  })
})

describe('mcpPolicy dataset deletion', () => {
  test.each([
    'projects/{projectId}/datasets/{name}',
    'v1/datasets/example',
    'https://api.sanity.io/v2021-06-07/projects/abc123/datasets/example',
  ])('refuses DELETE on %j and hands off to Manage', (endpoint) => {
    const flags = {method: 'delete'}
    expect(validate('api', {args: {endpoint}, flags})).toBe(false)
    expect(denialReason(endpoint, flags)).toContain('https://www.sanity.io/manage')
  })

  test.each([
    {endpoint: 'datasets/example', method: 'GET'},
    {endpoint: 'projects/abc123/datasets', method: 'GET'},
    {endpoint: 'projects/abc123/datasets/example', method: 'PUT'},
    {endpoint: 'projects/abc123/datasets/example/tags/test-tag', method: 'DELETE'},
  ])('allows $method on $endpoint', ({endpoint, method}) => {
    const flags = {method}
    expect(validate('api', {args: {endpoint}, flags})).toBe(true)
    expect(denialReason(endpoint, flags)).toBeUndefined()
  })
})

describe('mcpPolicy api token routes', () => {
  test.each([
    'users/me',
    'projects',
    'projects/{projectId}',
    'projects/abc123/datasets',
    'projects/abc123/users/me',
    'v2021-06-07/projects/abc123/cors',
    'organizations/org1/grants',
    'access/project/abc123/roles',
    'access/project/abc123/users',
    'access/project/abc123/invites/token/lookup',
    'auth/providers',
    'data/query/production?query=*[_type == "tokens"]',
    'data/doc/production/tokens',
    'https://api.sanity.io/v2021-06-07/projects/abc123',
    'https://abc123.api.sanity.io/v1/data/query/production?tokens=1',
    '',
    42,
    undefined,
  ])('allows %j', (endpoint) => {
    expect(validate('api', {args: {endpoint}})).toBe(true)
    expect(denialReason(endpoint)).toBeUndefined()
  })

  test.each([
    // Projects API
    'projects/abc123/tokens',
    'projects/{projectId}/tokens',
    'projects/abc123/tokens/tok_1',
    '/projects/abc123/tokens/',
    '//projects//abc123//tokens',
    'v2021-06-07/projects/abc123/tokens',
    '/vX/projects/abc123/tokens',
    'v1/projects/abc123/tokens?label=agent',
    'projects/abc123/tokens#fragment',
    'PROJECTS/abc123/Tokens',
    'projects/abc123/%74okens',
    'projects/abc123/%2574okens',
    'projects%2Fabc123%2Ftokens',
    'projects\\abc123\\tokens',
    'projects/abc123/tokens;x=1',
    'projects/abc123/datasets/../tokens',
    'projects/abc123/datasets/%2e%2e/tokens',
    'users/../projects/abc123/tokens',
    // Organizations
    'organizations/org1/tokens',
    'organizations/org1/robots',
    // Access API robots, used by `sanity tokens`
    'access/project/abc123/robots',
    'access/organization/org1/robots/robot1',
    'access/robots/me',
    'access/robots/me/rotate',
    'v2025-07-11/access/project/abc123/robots?sendNotification=false',
    // Auth session exchange
    'auth/fetch?sid=session',
    // Full URLs, on either host family
    'https://api.sanity.io/v2021-06-07/projects/abc123/tokens',
    'https://api.sanity.io/v2021-06-07/projects/abc123/datasets/../tokens',
    'https://abc123.api.sanity.io/v1/projects/abc123/tokens',
    'https://api.sanity.work/v2025-07-11/access/project/abc123/robots',
    'HTTPS://API.SANITY.IO/V2021-06-07/PROJECTS/ABC123/TOKENS',
    'https://api.sanity.io/v1/projects/abc123/%74okens?x=1',
  ])('refuses %j and explains how to create a token instead', (endpoint) => {
    expect(validate('api', {args: {endpoint}})).toBe(false)
    expect(validate('api', {args: {endpoint}, flags: {method: 'GET'}})).toBe(false)
    expect(validate('api', {args: {endpoint}, flags: {method: 'DELETE'}})).toBe(false)

    const reason = denialReason(endpoint)
    expect(reason).toContain('https://www.sanity.io/manage')
    expect(reason).toContain('sanity tokens create')
  })

  test.each([
    'projects/abc123/tok\tens',
    'projects/abc123/tok\nens',
    'projects/abc123/tok\rens',
    'projects/abc123/\ttokens',
    'pro\tjects/abc123/tokens',
    '\u0000projects/abc123/tokens',
    'projects/abc123/tokens\u001F',
    'projects/abc123/tok\u007Fens',
    'https://api.sanity.io/v1/projects/abc123/tok\tens',
    'https://api.sanity.io/v1/projects/abc123/datasets?x=\t',
    ' projects/abc123/tokens',
    'projects/abc123/tokens ',
    'projects/abc123/tok ens',
    'projects/abc123/tok\u00A0ens',
    'not a URL',
  ])('refuses %j, which the URL parser could read differently', (endpoint) => {
    expect(validate('api', {args: {endpoint}})).toBe(false)
  })

  test.each([
    {endpoint: '{projectId}/tokens', flags: {project: 'projects'}},
    {endpoint: 'v1/{projectId}/abc123/tokens', flags: {project: 'projects'}},
    {endpoint: 'projects/abc123/{dataset}', flags: {dataset: 'tokens'}},
    {endpoint: 'projects/abc123/{datasetName}', flags: {dataset: 'robots'}},
    {endpoint: 'projects/abc123/datasets/{name}', flags: {dataset: 'tokens'}},
    {endpoint: 'projects/{projectId}/{dataset}', flags: {dataset: 'tokens', project: 'abc123'}},
    {endpoint: '{projectId}/abc123/{dataset}', flags: {dataset: 'tokens', project: 'projects'}},
    {endpoint: 'auth/{dataset}?sid=session', flags: {dataset: 'fetch'}},
    {endpoint: 'access/robots/{projectId}', flags: {project: 'me'}},
    {endpoint: 'access/{projectId}/abc123/robots', flags: {project: 'project'}},
    {endpoint: '{PROJECTID}/abc123/tokens', flags: {project: 'projects'}},
    {endpoint: 'organizations/org1/{dataset}?x=1', flags: {dataset: 'tokens'}},
    {endpoint: 'https://api.sanity.io/v1/projects/abc123/{dataset}', flags: {dataset: 'tokens'}},
  ])('refuses $endpoint when a placeholder value completes a token route', ({endpoint, flags}) => {
    expect(validate('api', {args: {endpoint}, flags})).toBe(false)
    expect(denialReason(endpoint, flags)).toContain('sanity tokens create')
  })

  test.each([
    {endpoint: 'projects/{projectId}/datasets', flags: {project: 'abc123'}},
    {endpoint: 'data/query/{dataset}', flags: {dataset: 'production', project: 'abc123'}},
    {endpoint: 'data/query/{dataset}', flags: {dataset: 'tokens', project: 'abc123'}},
    {endpoint: 'data/query/{dataset}', flags: {dataset: '~alias_1'}},
    {endpoint: 'projects/{projectId}/datasets/{name}', flags: {dataset: 'prod-2', project: 'a1'}},
    {endpoint: 'projects/{projectId}', flags: {'api-version': 'v2025-02-19'}},
    {endpoint: 'projects/{projectId}', flags: {'api-version': 'vX'}},
    {endpoint: 'users/me', flags: {'api-version': '1'}},
  ])('allows $endpoint with safe placeholder values', ({endpoint, flags}) => {
    expect(validate('api', {args: {endpoint}, flags})).toBe(true)
  })

  test.each([
    {project: 'abc/../projects'},
    {project: 'projects/abc123/tokens'},
    {project: 'abc/tokens'},
    {project: 'abc123\\tokens'},
    {project: 'abc123?x'},
    {project: 'abc123#x'},
    {project: 'abc%2Ftokens'},
    {project: '..'},
    {project: 'abc.evil'},
    {project: 'user@abc123'},
    {project: 'abc\t123'},
    {project: 'abc 123'},
    {project: 'abc\u0000'},
    {project: ''},
    {project: 42},
    {dataset: 'production/../../tokens'},
    {dataset: 'prod%2e%2e'},
    {dataset: 'tok\nens'},
    {dataset: 'a b'},
    {'api-version': 'v1/projects/abc123/tokens'},
    {'api-version': 'v2021-06-07#'},
  ])('refuses the URL value %j, which could change the request path or host', (flags) => {
    expect(validate('api', {args: {endpoint: 'data/query/{dataset}'}, flags})).toBe(false)
    expect(validate('api', {args: {endpoint: 'users/me'}, flags})).toBe(false)
  })

  test('keeps the generic refusal for other denials', () => {
    expect(validate('api', {args: {endpoint: 'users/me'}, flags: {field: ['body=@x.json']}})).toBe(
      false,
    )
    expect(denialReason('users/me')).toBeUndefined()
  })
})
