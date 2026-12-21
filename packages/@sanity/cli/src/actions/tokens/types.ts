export interface Role {
  appliesToRobots: boolean
  appliesToUsers: boolean
  description: string
  isCustom: boolean
  name: string
  resourceId: string
  resourceType: string
  title: string
}

export type SelectedTokenRole = Pick<Role, 'name' | 'title'>

export interface Membership {
  resourceId: string
  resourceType: string
  roleNames: string[]

  addedAt?: string
  lastSeenAt?: string | null
  resourceUserId?: string | null
}

export type RobotCreator = {id: null; type: 'service'} | {id: string; type: 'robot' | 'user'}

export interface Robot {
  createdAt: string
  id: string
  label: string
  memberships: Membership[]

  createdBy?: RobotCreator
  description?: string
  expiresAt?: string | null
  lastSeenAt?: string
  managedBy?: {
    resourceId: string
    resourceType: string
  }
  tokenId?: string
  tokenPrefix?: string
}

export interface RobotWithToken extends Robot {
  token: string
}

export interface TokenScope {
  resourceId: string
  resourceType: 'organization' | 'project'
}
