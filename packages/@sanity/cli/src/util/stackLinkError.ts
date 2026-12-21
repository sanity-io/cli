import {join, relative} from 'node:path'
import {getSystemErrorMap} from 'node:util'

import {STACK_CONFIG_DIR, STACK_CONFIG_FILE} from '@sanity/blueprints/resolve'

import {type IncompleteStackLink} from './checkoutBlueprint.js'

interface UnreadableStackLink {
  directory: string
  error: unknown
}

export class StackLinkReadError extends Error {
  constructor(link: UnreadableStackLink, cwd: string) {
    super(describeStackLinkProblem(link, cwd), {cause: link.error})
  }
}

export function describeStackLinkProblem(
  link: IncompleteStackLink | UnreadableStackLink,
  relativeTo?: string,
): string {
  const file = join(link.directory, STACK_CONFIG_DIR, STACK_CONFIG_FILE)
  const path = relativeTo ? relative(relativeTo, file) : file
  const repair = 'Run `sanity blueprints config --edit` to repair it.'

  if ('error' in link) {
    const {error} = link
    const cause = error instanceof Error ? (error.cause ?? error) : error
    if (cause instanceof SyntaxError) {
      return `The Stack link in \`${path}\` contains invalid JSON. ${repair}`
    }

    const code = cause instanceof Error && 'code' in cause ? cause.code : undefined
    if (code === 'EISDIR') {
      return `The Stack link path \`${path}\` is a directory. Move the directory to another path. ${repair}`
    }
    const unreadable = `Could not read the local Blueprint Stack link at \`${path}\`.`
    if (code === 'EACCES' || code === 'EPERM') {
      return `${unreadable} Check its file permissions. ${repair}`
    }
    if (cause instanceof Error && 'errno' in cause && typeof cause.errno === 'number') {
      const reason = getSystemErrorMap().get(cause.errno)?.[1]
      if (reason) return `${unreadable} The filesystem reported "${reason}". ${repair}`
    }
    return `${unreadable} ${repair}`
  }

  const missing = link.missing.map((field) =>
    field === 'stackId' ? 'a valid `stackId`' : 'a valid scope (`projectId` or `organizationId`)',
  )
  return `The Stack link in \`${path}\` needs ${missing.join(' and ')}. ${repair}`
}
