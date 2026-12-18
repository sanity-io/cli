import {
  allow,
  type CommandPolicySet,
  conditionalDenyFlags,
  conditionalPolicy,
  deny,
} from '@sanity/cli-core/commandPolicy'

import {contextCommandTable} from '../../../actions/context/commandTable.js'
import {isRemoteAssetSource} from '../../../util/isRemoteAssetSource.js'

function apiValidator({
  args,
  flags,
}: {
  args: Readonly<Record<string, unknown>>
  flags: Readonly<Record<string, unknown>>
}): boolean {
  const fields: unknown[] = Array.isArray(flags.field) ? flags.field : []

  const fieldReadsFromHost = fields.some((field) => {
    if (typeof field !== 'string') return false
    const separatorIndex = field.indexOf('=')
    return separatorIndex > 0 && field[separatorIndex + 1] === '@'
  })
  if (fieldReadsFromHost) return false

  const headers: unknown[] = Array.isArray(flags.header) ? flags.header : []

  const headerOverridesAuthentication = headers.some((header) => {
    if (typeof header !== 'string') return false
    const separatorIndex = header.indexOf(':')
    if (separatorIndex <= 0) return false

    const name = header.slice(0, separatorIndex).trim().toLowerCase()
    return name === 'authorization' || name === 'cookie'
  })

  if (headerOverridesAuthentication) return false

  const endpoint = typeof args.endpoint === 'string' ? URL.parse(args.endpoint) : null
  const urlEmbedsCredentials =
    endpoint !== null && (endpoint.username !== '' || endpoint.password !== '')
  if (urlEmbedsCredentials) return false

  return !endpointHandlesTokens(args.endpoint, flags)
}

const TOKEN_ENDPOINT_DENIAL =
  'Requests to token endpoints would return the secret in this output. ' +
  'Ask the user to create the token in Manage (https://www.sanity.io/manage) ' +
  'or by running `sanity tokens create` in their own terminal, and to store it themselves.'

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

/**
 * Whether a `sanity api` endpoint argument reaches a route that creates,
 * rotates, lists or reveals API tokens. Matched on every HTTP method, since
 * the `tokens` commands are denied outright as well.
 *
 * The path is normalized to see past spellings that resolve to the same
 * route: full URLs on any host, an API version prefix, query strings and
 * fragments, letter case, repeated or trailing slashes, backslashes,
 * (repeatedly) percent-encoded characters, `;` parameters and dot segments.
 * Both the raw and the dot-resolved segments are checked, and a marker
 * anywhere after its root counts, so ambiguous paths are refused.
 */
function endpointHandlesTokens(
  endpoint: unknown,
  flags?: Readonly<Record<string, unknown>>,
): boolean {
  if (typeof endpoint !== 'string') return false

  const rawPath = endpoint.split(/[?#]/, 1)[0] ?? ''
  const paths = [rawPath]
  if (/^https?:/i.test(endpoint)) {
    const url = URL.parse(endpoint)
    if (url) paths.push(url.pathname)
  } else if (flags) {
    const substituted = substituteEndpointPlaceholders(rawPath, flags)
    if (substituted !== rawPath) paths.push(substituted.split(/[?#]/, 1)[0] ?? '')
  }

  return paths.some((path) => {
    const segments = decodePercentEncoding(path)
      .replaceAll(/[\t\n\r]/g, '')
      .toLowerCase()
      .split(/[/\\]/)
      .map((segment) => segment.split(';', 1)[0] ?? '')
      .filter((segment) => segment !== '' && segment !== '.')
    return containsTokenRoute(segments) || containsTokenRoute(resolveDotSegments(segments))
  })
}

/**
 * Mirrors the placeholder substitution `resolveEndpoint` performs from flags
 * so a token route hidden behind `{projectId}`, `{dataset}`, `{datasetName}`,
 * or dataset `{name}` is caught before the request runs.
 */
function substituteEndpointPlaceholders(
  path: string,
  flags: Readonly<Record<string, unknown>>,
): string {
  const projectId = typeof flags.project === 'string' ? flags.project : undefined
  const dataset = typeof flags.dataset === 'string' ? flags.dataset : undefined
  if (!projectId && !dataset) return path

  const segments = path.split('/').filter((segment) => segment !== '')
  let changed = false
  const substituted = segments.map((segment, index) => {
    if (segment === '{projectId}' && projectId) {
      changed = true
      return projectId
    }
    if (
      dataset &&
      (segment === '{dataset}' ||
        segment === '{datasetName}' ||
        (segment === '{name}' && segments[index - 1] === 'datasets'))
    ) {
      changed = true
      return dataset
    }
    return segment
  })

  return changed ? substituted.join('/') : path
}

function containsTokenRoute(segments: string[]): boolean {
  return segments.some((segment, index) => {
    const markers = TOKEN_ROUTE_MARKERS[segment]
    return markers !== undefined && segments.slice(index + 1).some((next) => markers.has(next))
  })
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
 * a usage error, but cannot cause local filesystem access. Destructive remote
 * operations are allowed and do not by themselves make a command unsafe.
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
  // Token routes are refused like the `tokens` commands: a minted or rotated
  // secret would come back in the tool output.
  api: conditionalPolicy({
    denialReason: ({args, flags}) =>
      endpointHandlesTokens(args.endpoint, flags) ? TOKEN_ENDPOINT_DENIAL : undefined,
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
  'datasets:delete': allow,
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
