import {
  allow,
  type CommandPolicySet,
  conditionalDenyFlags,
  conditionalPolicy,
  deny,
} from '@sanity/cli-core/commandPolicy'

import {API_VERSION_SEGMENT_RE} from '../../../actions/api/constants.js'
import {contextCommandTable} from '../../../actions/context/commandTable.js'
import {isRemoteAssetSource} from '../../../util/isRemoteAssetSource.js'

type ApiInvocation = {
  args: Readonly<Record<string, unknown>>
  flags: Readonly<Record<string, unknown>>
}

function apiValidator({args, flags}: ApiInvocation): boolean {
  const fields: unknown[] = Array.isArray(flags.field) ? flags.field : []

  const fieldReadsFromHost = fields.some((field) => {
    if (typeof field !== 'string') return false
    const separatorIndex = field.indexOf('=')
    return separatorIndex > 0 && field[separatorIndex + 1] === '@'
  })
  if (fieldReadsFromHost) return false

  if (hasHeader(flags.header, AUTH_HEADERS)) return false

  const endpoint = typeof args.endpoint === 'string' ? URL.parse(args.endpoint) : null
  const urlEmbedsCredentials =
    endpoint !== null && (endpoint.username !== '' || endpoint.password !== '')
  if (urlEmbedsCredentials) return false

  if (typeof args.endpoint === 'string' && hasAmbiguousCharacters(args.endpoint)) return false

  const urlValuesAreUnsafe = URL_VALUE_FLAGS.some(
    (name) => flags[name] !== undefined && !isSafeUrlValue(flags[name]),
  )
  if (urlValuesAreUnsafe) return false

  return !protectedApiDenial({args, flags})
}

const AUTH_HEADERS = new Set(['authorization', 'cookie'])
const METHOD_OVERRIDE_HEADERS = new Set([
  'x-http-method',
  'x-http-method-override',
  'x-method-override',
])

function hasHeader(headers: unknown, names: ReadonlySet<string>): boolean {
  if (!Array.isArray(headers)) return false
  return headers.some((header) => {
    if (typeof header !== 'string') return false
    const separatorIndex = header.indexOf(':')
    return separatorIndex > 0 && names.has(header.slice(0, separatorIndex).trim().toLowerCase())
  })
}

/**
 * ASCII control characters, which the WHATWG URL parser strips (tab, LF, CR)
 * or trims (leading and trailing C0 controls) before the request goes out, so
 * `tok\tens` would be matched as written but sent as `tokens`.
 */
// eslint-disable-next-line no-control-regex -- matching control characters is the point
const CONTROL_CHARACTER_RE = /[\u0000-\u001F\u007F]/

/**
 * Whether the endpoint could be read differently by this policy and by the
 * URL parser that builds the request: any ASCII control character, or
 * whitespace in the path. Whitespace after `?` or `#` stays allowed, so GROQ
 * queries can be passed in the query string.
 */
function hasAmbiguousCharacters(endpoint: string): boolean {
  const path = endpoint.split(/[?#]/, 1)[0] ?? ''
  return CONTROL_CHARACTER_RE.test(endpoint) || /\s/.test(path)
}

/**
 * Flags whose values `sanity api` writes into the request URL: `--project`
 * fills `{projectId}` and the project host name, `--dataset` fills the
 * dataset placeholders, and `--api-version` becomes the version segment.
 */
const URL_VALUE_FLAGS = ['api-version', 'dataset', 'project'] as const

/**
 * Project IDs, dataset names (and `~` aliases) and API versions are all a
 * single segment of letters, digits, `_`, `-` and `~`. Anything else (a
 * separator, an escape, a dot segment, whitespace or a control character)
 * could change the request URL after the endpoint was checked, so it is
 * refused.
 */
function isSafeUrlValue(value: unknown): boolean {
  return typeof value === 'string' && /^[\w~-]+$/.test(value)
}

const TOKEN_ENDPOINT_DENIAL =
  'Requests to token endpoints would return the secret in this output. ' +
  'Ask the user to create the token in Manage (https://www.sanity.io/manage) ' +
  'or by running `sanity tokens create` in their own terminal, and to store it themselves.'

const DATASET_DELETION_DENIAL =
  'Deleting an entire dataset requires the user to confirm the deletion in Manage ' +
  '(https://www.sanity.io/manage). Show them the project and dataset and help them verify a backup first.'

const ACCESS_CHANGE_DENIAL =
  'The MCP API command cannot change invitations, membership, or access roles. ' +
  'Ask the user to manage access in Manage (https://www.sanity.io/manage) ' +
  'or run `sanity users invite` in their own terminal.'

const TELEMETRY_CHANGE_DENIAL =
  'Ask the user to run `sanity telemetry enable` or `sanity telemetry disable` in their own terminal.'

/**
 * Token-handling routes, as a root segment and the segments that mark a token
 * route anywhere after it: `projects/{id}/tokens[/{tokenId}]`, the
 * `organizations/{id}` equivalent, the Access API robots that
 * `sanity tokens` uses (`access/{type}/{id}/robots[/{robotId}]`,
 * `access/robots/me[/rotate]`), and `auth/fetch`, which exchanges a login
 * session for a token.
 */
const TOKEN_ROUTE_MARKERS: Record<string, ReadonlySet<string>> = {
  access: new Set(['robots', 'tokens']),
  auth: new Set(['fetch', 'token', 'tokens']),
  organizations: new Set(['robots', 'tokens']),
  projects: new Set(['robots', 'tokens']),
}

const ACCESS_COLLECTIONS = new Set(['invites', 'permissions', 'requests', 'roles', 'users'])
const LEGACY_ACCESS_COLLECTIONS = new Set([
  'acl',
  'grants',
  'invites',
  'permissionresources',
  'permissionresourceschemas',
  'roles',
  'users',
])

function getRouteSegments(segments: string[]): string[] {
  const startsWithOrigin = segments[0] === 'https:' || segments[0] === 'http:'
  const start = startsWithOrigin ? 2 : 0
  const prefix = segments[start] ?? ''
  const hasVersion =
    prefix === 'vx' ||
    prefix === '{apiversion}' ||
    prefix === '{apiv}' ||
    API_VERSION_SEGMENT_RE.test(prefix)
  return segments.slice(start + Number(hasVersion))
}

function containsAccessChangeRoute(segments: string[]): boolean {
  const [root, first, collection, accessCollection = '', datasetCollection = ''] =
    getRouteSegments(segments)
  if (root === 'access') {
    return first === 'invites' || first === 'requests' || ACCESS_COLLECTIONS.has(accessCollection)
  }
  if (root === 'invitations') return true
  if (root === 'projects' || root === 'organizations') {
    return (
      LEGACY_ACCESS_COLLECTIONS.has(collection ?? '') ||
      (collection === 'datasets' && LEGACY_ACCESS_COLLECTIONS.has(datasetCollection))
    )
  }
  return root === 'auth' && segments.includes('role-mappings')
}

function containsTelemetryConsentRoute(segments: string[]): boolean {
  const [root, user, section, consent] = getRouteSegments(segments)
  return root === 'users' && user === 'me' && section === 'consents' && consent === 'telemetry'
}

function isReadOnlyRequest(flags: Readonly<Record<string, unknown>>): boolean {
  if (hasHeader(flags.header, METHOD_OVERRIDE_HEADERS)) return false

  if (typeof flags.method === 'string') {
    const method = flags.method.toUpperCase()
    return method === 'GET' || method === 'HEAD'
  }

  // The API command defaults to POST when fields supply a body.
  return (
    flags.input === undefined &&
    ![flags.field, flags['raw-field']].some((fields) => Array.isArray(fields) && fields.length > 0)
  )
}

function protectedApiDenial({args, flags}: ApiInvocation): string | undefined {
  const paths = requestPaths(args.endpoint, flags)
  if (paths.some((segments) => containsTokenRoute(segments))) return TOKEN_ENDPOINT_DENIAL
  if (
    typeof flags.method === 'string' &&
    flags.method.toUpperCase() === 'DELETE' &&
    paths.some((segments) => containsDatasetDeletionRoute(segments))
  ) {
    return DATASET_DELETION_DENIAL
  }
  if (isReadOnlyRequest(flags)) return undefined
  if (paths.some((segments) => containsAccessChangeRoute(segments))) {
    return ACCESS_CHANGE_DENIAL
  }
  if (paths.some((segments) => containsTelemetryConsentRoute(segments))) {
    return TELEMETRY_CHANGE_DENIAL
  }
  return undefined
}

/**
 * Collect the path spellings the API command and URL parser may use, including
 * paths with placeholders filled in from the project and dataset flags.
 */
function requestPaths(endpoint: unknown, flags: Readonly<Record<string, unknown>>): string[][] {
  if (typeof endpoint !== 'string') return []

  const filled = fillPathPlaceholders(endpoint, flags)
  const paths = normalizedPaths(endpoint)
  return endpoint === filled ? paths : [...paths, ...normalizedPaths(filled)]
}

function normalizedPaths(endpoint: string): string[][] {
  // `resolveEndpoint` only splits off the query string, so a path that goes
  // on after a `#` is checked both with and without it.
  const paths = [endpoint.split(/[?#]/, 1)[0] ?? '', endpoint.split('?', 1)[0] ?? '']
  // The pathname the URL parser itself produces, which also drops what it
  // strips (control characters are refused before this, as a second line).
  const url = /^https?:/i.test(endpoint)
    ? URL.parse(endpoint)
    : URL.parse(endpoint, 'https://api.sanity.io/')
  if (url) paths.push(url.pathname)

  return paths.flatMap((path) => {
    const segments = decodePercentEncoding(path)
      .toLowerCase()
      .split(/[/\\]/)
      .map((segment) => segment.split(';', 1)[0] ?? '')
      .filter((segment) => segment !== '' && segment !== '.')
    return [segments, resolveDotSegments(segments)]
  })
}

function fillPathPlaceholders(endpoint: string, flags: Readonly<Record<string, unknown>>): string {
  const values: Record<string, unknown> = {
    dataset: flags.dataset,
    datasetname: flags.dataset,
    name: flags.dataset,
    projectid: flags.project,
  }
  const [path = '', ...query] = endpoint.split('?')
  const filled = path
    .split('/')
    .map((segment) => {
      const placeholder = /^\{([^{}]+)\}$/.exec(segment)?.[1]?.toLowerCase()
      const value = placeholder === undefined ? undefined : values[placeholder]
      return typeof value === 'string' ? value : segment
    })
    .join('/')

  return [filled, ...query].join('?')
}

function containsTokenRoute(segments: string[]): boolean {
  return segments.some((segment, index) => {
    const markers = Object.hasOwn(TOKEN_ROUTE_MARKERS, segment) && TOKEN_ROUTE_MARKERS[segment]
    return markers && segments.slice(index + 1).some((next) => markers.has(next))
  })
}

function containsDatasetDeletionRoute(segments: string[]): boolean {
  // Both the global and project APIs end whole-dataset routes in datasets/{name}.
  return segments.at(-2) === 'datasets'
}

function resolveDotSegments(segments: string[]): string[] {
  const resolved: string[] = []
  for (const segment of segments) {
    if (segment === '..') resolved.pop()
    else resolved.push(segment)
  }
  return resolved
}

/**
 * Decodes ASCII percent-escapes until none remain, so double-encoded names
 * are caught too. Malformed or non-ASCII escapes are left as they are rather
 * than failing the whole path.
 */
function decodePercentEncoding(value: string): string {
  let current = value
  for (let round = 0; round < 8; round++) {
    const next = current.replaceAll(/%([0-7][\da-f])/gi, (_match, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    if (next === current) return current
    current = next
  }
  return current
}

/**
 * The context commands of the command table. Each is a remote request, except:
 * `--watch` polls with no deadline, so a stuck job or sync would hang the MCP
 * tool call; `sources create --file`/`--text` and `sources upload` read local
 * files or stdin; `documents content --output` writes a local file; and
 * `documents content --format raw` writes bytes straight to the process's
 * stdout, past the output capture, so they would land in the MCP host's own
 * stream.
 */
const contextCommandPolicies: CommandPolicySet = Object.fromEntries(
  contextCommandTable.map((entry) => {
    const id = entry.id.replaceAll(' ', ':')
    if (entry.id === 'context sources upload') return [id, deny]
    if (entry.id === 'context documents content') {
      return [
        id,
        conditionalPolicy({
          deniedFlags: ['output'],
          validate: ({flags}) => flags.format !== 'raw',
        }),
      ]
    }
    const denied = [
      ...('watch' in entry ? ['watch'] : []),
      ...(entry.id === 'context sources create' ? ['file', 'text'] : []),
    ]
    return [id, denied.length > 0 ? conditionalDenyFlags(...denied) : allow]
  }),
)

/**
 * MCP programmatic mode disables local project/config discovery (see the CLI
 * execution context). Missing project or dataset values may therefore produce
 * a usage error, but cannot cause local filesystem access. Users confirm
 * whole-dataset deletion outside MCP.
 *
 * Every command this package contributes must have exactly one policy here:
 * - allow: every valid invocation is safe
 * - conditional: safety depends on parsed arguments or flags
 * - deny: no invocation is safe
 *
 * Commands contributed by plugins are not listed here. Each plugin declares
 * policies for its own commands (see `PluginInvocationPolicies` in
 * `@sanity/cli-core/commandPolicy`).
 */
export const mcpPolicy: CommandPolicySet = {
  // Special exception, this can be very dangerous but is also super useful
  // to expose. Refuse authentication overrides and host input channels:
  // `--token`, Authorization, and Cookie headers replace the MCP user's authentication,
  // URL-embedded credentials replace it with Basic authentication,
  // `--input` reads the request body from the host's filesystem or stdin, and
  // `-F key=@<file>` / `-F key=@-` field values do the same.
  // Protect token and access operations and whole-dataset deletion as in their dedicated commands.
  api: conditionalPolicy({
    denialReason: protectedApiDenial,
    deniedFlags: ['input', 'token'],
    validate: apiValidator,
  }),

  // --file reads from the machine running the command and must only run locally.
  'assets:upload': conditionalPolicy({
    deniedFlags: ['content-type', 'file'],
    validate: ({flags}) => typeof flags['from-url'] === 'string' && flags['from-url'].length > 0,
  }),

  'backups:disable': allow,
  // Writes a downloaded backup to the local filesystem.
  'backups:download': deny,
  'backups:enable': allow,
  'backups:list': allow,

  // Requires a local Studio project and writes build output to disk.
  build: deny,

  // Reads and rewrites local source code.
  codemod: deny,

  ...contextCommandPolicies,
  'context:entries:get': allow,
  'context:entries:list': allow,
  'context:issues:get': allow,
  'context:issues:list': allow,
  'context:mcp:create': allow,
  'context:mcp:delete': allow,
  'context:mcp:get': allow,
  'context:mcp:list': allow,
  'context:mcp:status': allow,
  'context:mcp:update': allow,
  'context:query': allow,

  'cors:add': allow,
  'cors:delete': allow,
  'cors:list': allow,

  'datasets:alias:create': allow,
  'datasets:alias:delete': allow,
  'datasets:alias:link': allow,
  'datasets:alias:unlink': allow,
  'datasets:copy': allow,
  'datasets:create': allow,
  // The user confirms whole-dataset deletion in Manage.
  'datasets:delete': deny,
  'datasets:embeddings:disable': allow,
  'datasets:embeddings:enable': allow,
  'datasets:embeddings:status': allow,
  // Writes dataset contents and assets to the local filesystem.
  'datasets:export': deny,
  // Reads import data from the local filesystem and may replace documents.
  'datasets:import': deny,
  'datasets:list': allow,
  'datasets:visibility:get': allow,
  'datasets:visibility:set': allow,

  // Inspects local project files and can print authentication secrets.
  debug: deny,

  // Reads, builds, and deploys a local Studio project.
  deploy: deny,

  // Loads a local Studio project and starts a development server.
  dev: deny,

  // Opens a browser on the machine running the MCP server.
  'docs:browse': deny,
  // --web opens a browser on the machine running the MCP server.
  'docs:read': conditionalDenyFlags('web'),
  'docs:search': allow,

  // Reads and executes local project configuration for diagnostics.
  doctor: deny,

  // Reads document input from disk or launches a local editor.
  'documents:create': deny,
  'documents:delete': allow,
  'documents:get': allow,
  'documents:query': allow,
  // Loads a local Studio schema to validate documents.
  'documents:validate': deny,

  // Executes arbitrary code in the local Studio context.
  exec: deny,

  // Loads a local schema and deploys a GraphQL API.
  'graphql:deploy': deny,
  'graphql:list': allow,
  // --api loads GraphQL definitions from the local project; explicit project/dataset flags are safe.
  'graphql:undeploy': conditionalDenyFlags('api'),

  'hooks:attempt': allow,
  'hooks:create': allow,
  'hooks:delete': allow,
  'hooks:list': allow,
  'hooks:logs': allow,

  // Creates or modifies a local project and may install dependencies.
  init: deny,

  // Installs packages into the local project.
  install: deny,

  // Opens a browser on the machine running the MCP server.
  learn: deny,

  // Performs an authentication flow.
  login: deny,

  // Performs an authentication operation and clears local credentials.
  logout: deny,

  // Reads local project configuration and opens a browser.
  manage: deny,

  // Loads local Studio configuration and writes manifest files.
  'manifest:extract': deny,

  // Reads and writes local MCP client configuration.
  'mcp:configure': deny,

  // Writes an aspect definition to the local filesystem.
  'media:create-aspect': deny,
  'media:delete-aspect': allow,
  // Reads a local aspect definition before deploying it.
  'media:deploy-aspect': deny,
  // Writes media assets to the local filesystem.
  'media:export': deny,
  // A directory or archive source reads media assets from the local
  // filesystem. A URL source does not: Sanity fetches the asset itself, so the
  // only local input is the URL. `--replace-aspects` is meaningless for a URL
  // source (the command rejects the combination), so it is hidden here rather
  // than advertised as usable surface.
  'media:import': conditionalPolicy({
    deniedFlags: ['replace-aspects'],
    validate: ({args}) => typeof args.source === 'string' && isRemoteAssetSource(args.source),
  }),
  // media:pull-aspects and media:prune-aspect-data are hidden while the
  // config app is in beta, so they take the deny-by-default path like any
  // unlisted command. The exhaustiveness test forces explicit entries when
  // they are unhidden.

  // Creates migration source files in the local project.
  'migrations:create': deny,
  // Reads and loads migration definitions from the local project.
  'migrations:list': deny,
  // Executes local migration code that may perform arbitrary document mutations.
  'migrations:run': deny,

  // Writes project setup values and scaffolds local applications.
  new: deny,

  // --web opens a browser on the machine running the MCP server.
  'openapi:get': conditionalDenyFlags('web'),
  'openapi:list': conditionalDenyFlags('web'),

  // --logo reads an image from the machine running the command.
  'organizations:create': conditionalDenyFlags('logo'),
  'organizations:delete': allow,
  'organizations:get': allow,
  'organizations:list': allow,
  // --logo reads an image from the machine running the command, except --logo "", which removes
  // the logo and reads nothing.
  'organizations:update': conditionalPolicy({
    validate: ({flags}) => flags.logo === undefined || flags.logo === '',
  }),

  // Serves a local production build.
  preview: deny,

  // --logo reads an image from the machine running the command.
  'projects:create': conditionalDenyFlags('logo'),
  'projects:list': allow,
  // Reads locally stored claim URLs and robot tokens.
  'projects:unclaimed': deny,

  // Loads the local Studio configuration to resolve the datasets containing each schema.
  'schemas:delete': deny,
  // Loads local schema files before deploying them.
  'schemas:deploy': deny,
  // Loads local Studio configuration and writes an extracted schema to disk.
  'schemas:extract': deny,
  // Requires a local project and loads its schema configuration.
  'schemas:list': deny,
  // Loads and executes a local Studio schema.
  'schemas:validate': deny,

  // Installs skills into local editor configuration directories.
  'skills:install': deny,

  // Changes account telemetry preferences and mutates local cached configuration.
  'telemetry:disable': deny,
  // Changes account telemetry preferences and mutates local cached configuration.
  'telemetry:enable': deny,
  'telemetry:status': allow,

  // Creates authentication credentials.
  'tokens:create': deny,
  // Deletes authentication credentials.
  'tokens:delete': deny,
  // Exposes authentication credential metadata.
  'tokens:list': deny,
  // Replaces authentication credentials and exposes the new secret.
  'tokens:rotate': deny,

  // Reads the local schema and source files and writes generated types to the project.
  'typegen:generate': deny,

  // Loads local CLI and workbench configuration to identify the deployed Studio or application.
  undeploy: deny,

  // Grants a user access to a project.
  'users:invite': deny,
  'users:list': allow,

  // Reads the local project and installed package tree.
  versions: deny,

  // Reads the authenticated user from the API using the execution context token.
  whoami: allow,
}
