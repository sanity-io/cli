import {type Membership, type SelectedTokenRole} from './types.js'

type OrgRole = {key: string; roleName: string; title: string}

export type OrgPermission = {key: string; title: string} & ({roleName: string} | {roles: OrgRole[]})

export type Grant = {key: string; roles: string[]}

export const DEFAULT_ROLE = {
  name: 'viewer',
  title: 'Viewer',
} satisfies SelectedTokenRole

export const VIEWER_PUBLISHED_ROLE = 'viewer-published'

const PROJECT_PREFIX = 'project:'

const viewer = (roleName: string): OrgRole => ({
  key: 'viewer',
  roleName,
  title: 'Viewer',
})
const editor = (roleName: string): OrgRole => ({
  key: 'editor',
  roleName,
  title: 'Editor',
})

export const ORG_PERMISSIONS: OrgPermission[] = [
  {
    key: 'context',
    roles: [
      viewer('knowledge-base-viewer-robot'),
      editor('knowledge-base-editor-robot'),
      {
        key: 'developer',
        roleName: 'knowledge-base-developer-robot',
        title: 'Developer',
      },
    ],
    title: 'Context',
  },
  {
    key: 'blueprints',
    roleName: 'blueprints-deployer-robot',
    title: 'Blueprints',
  },
  {
    key: 'media-library',
    roles: [viewer('media-library-viewer-robot'), editor('media-library-editor-robot')],
    title: 'Media Library',
  },
  {
    key: 'canvas',
    roles: [viewer('canvas-viewer-robot'), editor('canvas-editor-robot')],
    title: 'Canvas',
  },
  {
    key: 'sdk-apps',
    roleName: 'sdk-app-editor-robot',
    title: 'Manage SDK Apps',
  },
  {
    key: 'access',
    roles: [viewer('access-viewer-robot'), editor('access-manager-robot')],
    title: 'Manage Access',
  },
  {
    key: 'deploy-studios',
    roleName: 'deploy-studio-robot',
    title: 'Deploy Studios (all projects)',
  },
]

export const ORG_ROLE_LABELS = new Map<string, string>(
  ORG_PERMISSIONS.flatMap((permission) => {
    if ('roleName' in permission) return [[permission.roleName, permission.title]]
    return permission.roles.map((role) => [role.roleName, `${permission.title}: ${role.title}`])
  }),
)

const findOrgPermission = (key: string) =>
  ORG_PERMISSIONS.find((permission) => permission.key === key)

export const isProjectGrant = (grant: Grant) => grant.key.startsWith(PROJECT_PREFIX)

const orgGrants = (grants: Grant[]) => grants.filter((grant) => !isProjectGrant(grant))

export function projectGrantKey(projectId: string): string {
  return `${PROJECT_PREFIX}${projectId}`
}

export function parseGrant(value: string): {error: string} | {grant: Grant} {
  const [key = '', roleList, ...extra] = value.split('=')
  const roles = roleList?.split(',') ?? []
  if (extra.length > 0 || roles.includes('')) {
    return {
      error: `Invalid grant "${value}". Use <permission>[=<role>] or project:<projectId>[=<role>[,<role>]]`,
    }
  }
  const grant = {key, roles: roles.length > 0 ? roles : [DEFAULT_ROLE.name]}

  if (key.startsWith(PROJECT_PREFIX) && key.length > PROJECT_PREFIX.length) {
    return {grant}
  }

  const permission = findOrgPermission(key)
  if (!permission) {
    const keys = [...ORG_PERMISSIONS.map((p) => p.key), `${PROJECT_PREFIX}<projectId>`]
    return {error: `Unknown grant "${key}". Use one of: ${keys.join(', ')}`}
  }

  if ('roleName' in permission) {
    return roles.length > 0
      ? {
          error: `Grant "${key}" does not take a role. Pass it as --grant ${key}`,
        }
      : {grant: {key, roles: []}}
  }

  if (roles.length > 1) {
    return {
      error: `Grant "${key}" takes one role. Pass it as --grant ${key}=<role>`,
    }
  }

  const roleKeys = permission.roles.map((role) => role.key)
  if (roles[0] && !roleKeys.includes(roles[0])) {
    return {
      error: `Invalid role "${roles[0]}" for "${key}". Use one of: ${roleKeys.join(', ')}`,
    }
  }

  return {grant}
}

export function formatGrant({key, roles}: Grant): string {
  return roles.length > 0 ? `${key}=${roles.join(',')}` : key
}

export function findGrantConflict(grants: Grant[]): string | undefined {
  const roleByPermission = new Map<string, string | undefined>()
  for (const {key, roles} of orgGrants(grants)) {
    if (roleByPermission.has(key) && roleByPermission.get(key) !== roles[0]) {
      return `Grant "${key}" was given with different roles. Pass it once.`
    }
    roleByPermission.set(key, roles[0])
  }
  return undefined
}

function toOrganizationRoleNames(grants: Grant[]): string[] {
  const roleNames = orgGrants(grants).flatMap(({key, roles}) => {
    const permission = findOrgPermission(key)
    if (!permission) return []
    if ('roleName' in permission) return [permission.roleName]
    return permission.roles.filter((role) => roles.includes(role.key)).map((role) => role.roleName)
  })
  return [...new Set(roleNames)]
}

function toProjectMemberships(grants: Grant[]): Membership[] {
  const rolesByProject = new Map<string, Set<string>>()
  for (const grant of grants.filter((grant) => isProjectGrant(grant))) {
    const projectId = grant.key.slice(PROJECT_PREFIX.length)
    rolesByProject.set(
      projectId,
      new Set([...(rolesByProject.get(projectId) ?? []), ...grant.roles]),
    )
  }

  return [...rolesByProject].map(([resourceId, roleNames]) => ({
    resourceId,
    resourceType: 'project',
    roleNames: [...roleNames],
  }))
}

export function getProjectTokenMembership(grants: Grant[]): Membership | undefined {
  const [membership, ...otherProjects] = toProjectMemberships(grants)
  return otherProjects.length === 0 && toOrganizationRoleNames(grants).length === 0
    ? membership
    : undefined
}

export function toMemberships(grants: Grant[], organizationId: string): Membership[] {
  const roleNames = toOrganizationRoleNames(grants)
  const projectMemberships = toProjectMemberships(grants)
  return roleNames.length > 0
    ? [{resourceId: organizationId, resourceType: 'organization', roleNames}, ...projectMemberships]
    : projectMemberships
}
