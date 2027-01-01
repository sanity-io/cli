import {constants} from 'node:fs'
import {readFile} from 'node:fs/promises'
import {join, posix, sep} from 'node:path'

import {readPackageJson, subdebug} from '@sanity/cli-core'
import {ENV_TEMPLATE_FILES, REQUIRED_ENV_VAR} from '@sanity/template-validator'
import {extract} from 'tar'

import {openRegularTemplateFile, regularTemplateFileExists} from './templateFiles.js'
import {writeEnvFileWithToken} from './writeEnvFileWithToken.js'

const debug = subdebug('remoteTemplate')

const DISALLOWED_PATHS = [
  // Prevent security risks from unknown GitHub Actions
  '/.github/',
]

const VCS_METADATA = new Set(['.git', '.hg', '.svn'])

const ENV_VAR = {
  ...REQUIRED_ENV_VAR,
  READ_TOKEN: 'SANITY_API_READ_TOKEN',
  WRITE_TOKEN: 'SANITY_API_WRITE_TOKEN',
} as const

type EnvData = {
  dataset: string
  projectId: string
  readToken?: string
  writeToken?: string
}
type EnvFileName = '.env' | '.env.local'

type GitHubUrlString =
  | `https://github.com/${string}/${string}`
  | `https://www.github.com/${string}/${string}`

export type RepoInfo = {
  branch: string
  filePath: string
  name: string
  username: string
}

export function getGitHubRawContentUrl(repoInfo: RepoInfo): string {
  const {branch, filePath, name, username} = repoInfo
  return `https://raw.githubusercontent.com/${username}/${name}/${branch}/${filePath}`
}

function isGitHubRepoShorthand(value: string): boolean {
  if (URL.canParse(value)) {
    return false
  }
  // This supports :owner/:repo and :owner/:repo/nested/path, e.g.
  // sanity-io/sanity
  // sanity-io/sanity/templates/next-js
  // sanity-io/templates/live-content-api
  // sanity-io/sanity/packages/@sanity/cli/test/test-template
  return /^[\w-]+\/[\w-.]+(\/[@\w-.]+)*$/.test(value)
}

function isGitHubRepoUrl(value: string | URL): value is GitHubUrlString | URL {
  if (!URL.canParse(value)) {
    return false
  }
  const url = new URL(value)
  const pathSegments = url.pathname.slice(1).split('/')

  return (
    url.protocol === 'https:' &&
    url.hostname === 'github.com' &&
    // The pathname must have at least 2 segments. If it has more than 2, the
    // third must be "tree" and it must have at least 4 segments.
    // https://github.com/:owner/:repo
    // https://github.com/:owner/:repo/tree/:ref
    pathSegments.length >= 2 &&
    (pathSegments.length > 2 ? pathSegments[2] === 'tree' && pathSegments.length >= 4 : true)
  )
}

async function downloadTarStream(
  url: string,
  bearerToken?: string,
): Promise<ReadableStream<Uint8Array>> {
  const headers: Record<string, string> = {}
  if (bearerToken) {
    headers.Authorization = `Bearer ${bearerToken}`
  }

  const res = await fetch(url, {headers})

  if (!res.body) {
    throw new Error(`Failed to download: ${url}`)
  }

  return res.body
}

export function checkIsRemoteTemplate(templateName?: string): boolean {
  return templateName?.includes('/') ?? false
}

export async function getGitHubRepoInfo(value: string, bearerToken?: string): Promise<RepoInfo> {
  let username = ''
  let name = ''
  let branch = ''
  let filePath = ''

  if (isGitHubRepoShorthand(value)) {
    const parts = value.split('/')
    username = parts[0]
    name = parts[1]
    // If there are more segments after owner/repo, they form the file path
    if (parts.length > 2) {
      filePath = parts.slice(2).join('/')
    }
  }

  if (isGitHubRepoUrl(value)) {
    const url = new URL(value)
    const pathSegments = url.pathname.slice(1).split('/')
    username = pathSegments[0]
    name = pathSegments[1]

    // If we have a "tree" segment, everything after branch is the file path
    if (pathSegments[2] === 'tree') {
      branch = pathSegments[3]
      if (pathSegments.length > 4) {
        filePath = pathSegments.slice(4).join('/')
      }
    }
  }

  if (!username || !name) {
    throw new Error('Invalid GitHub repository format')
  }

  const tokenMessage =
    'GitHub repository not found. For private repositories, use --template-token to provide an access token.\n\n' +
    'You can generate a new token at https://github.com/settings/personal-access-tokens/new\n' +
    'Set the token to "read-only" with repository access and a short expiry (e.g. 7 days) for security.'

  try {
    const headers: Record<string, string> = {}
    if (bearerToken) {
      headers.Authorization = `Bearer ${bearerToken}`
    }

    const infoResponse = await fetch(`https://api.github.com/repos/${username}/${name}`, {
      headers,
    })

    if (infoResponse.status !== 200) {
      if (infoResponse.status === 404) {
        throw new Error(tokenMessage)
      }
      throw new Error('GitHub repository not found')
    }

    const info = await infoResponse.json()

    return {
      branch: branch || info.default_branch,
      filePath,
      name,
      username,
    }
  } catch {
    throw new Error(tokenMessage)
  }
}

export async function downloadAndExtractRepo(
  root: string,
  {branch, filePath, name, username}: RepoInfo,
  bearerToken?: string,
): Promise<number> {
  let archivePath = filePath
  try {
    archivePath = decodeURIComponent(filePath)
  } catch {
    // URL pathnames can contain literal percent signs.
  }

  let rootPath: string | null = null
  let skippedLinks = 0
  await extract({
    cwd: root,
    filter: (p, entry) => {
      const posixPath = p.split(sep).join(posix.sep)
      if (rootPath === null) {
        const pathSegments = posixPath.split(posix.sep)
        rootPath = pathSegments.length > 0 ? pathSegments[0] : null
      }
      const containsVcsMetadata = posixPath.split(posix.sep).some((segment) => {
        // Windows ignores trailing dots and spaces in filenames.
        return VCS_METADATA.has(segment.toLowerCase().replace(/[ .]+$/, ''))
      })
      if (containsVcsMetadata) return false
      for (const disallowedPath of DISALLOWED_PATHS) {
        if (posixPath.includes(disallowedPath)) return false
      }
      if (!posixPath.startsWith(`${rootPath}${archivePath ? `/${archivePath}/` : '/'}`))
        return false
      if (entry.type === 'SymbolicLink' || entry.type === 'Link') {
        skippedLinks++
        debug('Skipping link entry %s', JSON.stringify(posixPath))
        return false
      }
      return true
    },
    input: await downloadTarStream(
      `https://codeload.github.com/${username}/${name}/tar.gz/${branch}`,
      bearerToken,
    ),
    strip: archivePath ? archivePath.split('/').length + 1 : 1,
  })
  return skippedLinks
}

async function writeRegularTemplateFile(path: string, contents: string): Promise<void> {
  const file = await openRegularTemplateFile(path, constants.O_CREAT | constants.O_WRONLY)
  try {
    await file.truncate()
    await file.writeFile(contents)
  } finally {
    await file.close()
  }
}

async function findEnvTemplate(root: string): Promise<string | undefined> {
  for (const name of ENV_TEMPLATE_FILES) {
    const path = join(root, name)
    if (await regularTemplateFileExists(path)) return path
  }
  return undefined
}

export async function getEnvTemplateTokenRequirements(
  root: string,
  targetName: EnvFileName,
): Promise<{read: boolean; write: boolean}> {
  const templatePath = await findEnvTemplate(root)
  if (!templatePath) return {read: false, write: false}

  await regularTemplateFileExists(join(root, targetName))
  const templateContent = await readFile(templatePath, 'utf8')
  const read = templateContent.includes(ENV_VAR.READ_TOKEN)
  const write = templateContent.includes(ENV_VAR.WRITE_TOKEN)
  if (read || write) {
    await regularTemplateFileExists(join(root, '.gitignore'))
  }
  return {read, write}
}

export async function applyEnvVariables(
  root: string,
  envData: EnvData,
  targetName: EnvFileName = '.env',
): Promise<void> {
  const templatePath = await findEnvTemplate(root)

  if (!templatePath) {
    return // No template .env file found, skip
  }

  try {
    const templateContent = await readFile(templatePath, 'utf8')
    const {dataset, projectId, readToken = '', writeToken = ''} = envData

    const findAndReplaceVariable = (
      content: string,
      varRegex: RegExp | string,
      value: string,
      useQuotes: boolean,
    ) => {
      const varPattern = typeof varRegex === 'string' ? varRegex : varRegex.source
      const pattern = new RegExp(`.*${varPattern}=.*$`, 'gm')
      const matches = content.matchAll(pattern)

      let result = content
      for (const match of matches) {
        if (!match[0]) continue
        const varName = match[0].split('=')[0].trim()
        result = result.replaceAll(
          new RegExp(`${varName}=.*$`, 'gm'),
          `${varName}=${useQuotes ? `"${value}"` : value}`,
        )
      }

      return result
    }

    let envContent = templateContent
    const vars = [
      {pattern: ENV_VAR.PROJECT_ID, value: projectId},
      {pattern: ENV_VAR.DATASET, value: dataset},
      {pattern: ENV_VAR.READ_TOKEN, value: readToken},
      {pattern: ENV_VAR.WRITE_TOKEN, value: writeToken},
    ]
    const useQuotes = templateContent.includes('="')

    for (const {pattern, value} of vars) {
      envContent = findAndReplaceVariable(envContent, pattern, value, useQuotes)
    }

    const containsGeneratedToken = Boolean(
      (readToken && templateContent.includes(ENV_VAR.READ_TOKEN)) ||
      (writeToken && templateContent.includes(ENV_VAR.WRITE_TOKEN)),
    )
    if (containsGeneratedToken) {
      await writeEnvFileWithToken(root, targetName, envContent)
      return
    }
    await writeRegularTemplateFile(join(root, targetName), envContent)
  } catch (err) {
    debug(`Error setting environment variables: ${err}`)
    throw new Error(
      'Failed to set environment variables. This could be due to file permissions or the .env file format. See https://www.sanity.io/docs/environment-variables for details on environment variable setup.',
      {cause: err},
    )
  }
}

export async function tryApplyPackageName(root: string, name: string): Promise<void> {
  const path = join(root, 'package.json')
  try {
    if (!(await regularTemplateFileExists(path))) return
    const pkg = await readPackageJson(path)
    pkg.name = name

    await writeRegularTemplateFile(path, JSON.stringify(pkg, null, 2))
  } catch (error) {
    debug('Skipping package name update: %O', error)
  }
}
