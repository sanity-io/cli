import {type RobotCreator} from './types.js'

export function formatTokenCreator(createdBy?: RobotCreator): string {
  if (!createdBy) {
    return '-'
  }

  return createdBy.type === 'service' ? 'service' : `${createdBy.type}:${createdBy.id}`
}

export function formatTokenDescription(description?: string, maxLength = 60): string {
  const text = description?.replaceAll(/\s+/g, ' ').trim()
  if (!text) {
    return '-'
  }

  const chars = [...text]
  return chars.length <= maxLength ? text : `${chars.slice(0, maxLength - 1).join('')}…`
}
