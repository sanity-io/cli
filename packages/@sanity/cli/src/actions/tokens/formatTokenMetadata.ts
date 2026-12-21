import {stripVTControlCharacters} from 'node:util'

import {type RobotCreator} from './types.js'

export function formatTokenCreator(createdBy?: RobotCreator): string {
  if (!createdBy) {
    return '-'
  }

  return createdBy.type === 'service' ? 'service' : `${createdBy.type}:${createdBy.id}`
}

export function sanitizeTokenDisplayText(value?: string): string {
  if (!value) {
    return ''
  }

  return stripVTControlCharacters(value)
    .replaceAll(/\s+/g, ' ')
    .replaceAll(/\p{Cc}+/gu, '')
    .replaceAll(/\s+/g, ' ')
    .trim()
}

export function formatTokenDescription(description?: string, maxLength = 60): string {
  const text = sanitizeTokenDisplayText(description)
  if (!text) {
    return '-'
  }

  const chars = [...text]
  return chars.length <= maxLength ? text : `${chars.slice(0, maxLength - 1).join('')}…`
}
