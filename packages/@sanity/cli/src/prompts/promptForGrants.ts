import {type ChecklistItem, roleChecklist, select} from '@sanity/cli-core/ux'

import {
  DEFAULT_ROLE,
  type Grant,
  ORG_PERMISSIONS,
  type OrgPermission,
  projectGrantKey,
  VIEWER_PUBLISHED_ROLE,
} from '../actions/tokens/grants.js'
import {getTokenRoles} from '../services/tokens.js'

type Project = {displayName: string; id: string}

const defaultRole = {title: DEFAULT_ROLE.title, value: DEFAULT_ROLE.name}

function toOrgItem(permission: OrgPermission): ChecklistItem {
  const item = {name: permission.title, value: permission.key}
  if ('roleName' in permission) return item

  return {
    ...item,
    role: defaultRole.value,
    roles: permission.roles.map(({key, title}) => ({title, value: key})),
  }
}

function toProjectItem(project: Project, preselectedProjectId: string | undefined): ChecklistItem {
  return {
    checked: project.id === preselectedProjectId,
    loadRoles: async () => {
      const roles = await getTokenRoles(project.id)
      return roles
        .filter((role) => role.appliesToRobots)
        .map(({name, title}) => ({title, value: name}))
    },
    name: project.displayName,
    role: defaultRole.value,
    roles: [defaultRole],
    suffix: `(${project.id})`,
    value: projectGrantKey(project.id),
  }
}

export async function promptForGrants({
  preselectedProjectId,
  projects,
}: {
  preselectedProjectId: string | undefined
  projects: Project[]
}): Promise<Grant[]> {
  const answers = await roleChecklist({
    message: 'What should this token access?',
    sections: [
      {
        items: ORG_PERMISSIONS.map((permission) => toOrgItem(permission)),
        title: 'Organization',
      },
      {
        items: projects.map((project) => toProjectItem(project, preselectedProjectId)),
        title: 'Projects',
      },
    ],
  })

  const grants: Grant[] = []
  for (const {role, value} of answers) {
    const project = projects.find(({id}) => projectGrantKey(id) === value)
    const finalRole =
      project && role === DEFAULT_ROLE.name ? await promptForViewerAccess(project) : role
    grants.push({key: value, roles: finalRole ? [finalRole] : []})
  }
  return grants
}

async function promptForViewerAccess(project: Project): Promise<string> {
  const roles = await getTokenRoles(project.id)
  const hasViewerPublished = roles.some(
    (role) => role.appliesToRobots && role.name === VIEWER_PUBLISHED_ROLE,
  )
  if (!hasViewerPublished) return DEFAULT_ROLE.name

  return select({
    choices: [
      {
        description: 'For production sites and apps. Leaves out drafts and release versions',
        name: 'Published documents only',
        value: VIEWER_PUBLISHED_ROLE,
      },
      {
        description:
          'For previews and Visual Editing. Anyone with the token can read unpublished content, so keep it on a server',
        name: 'All documents, including drafts',
        value: DEFAULT_ROLE.name,
      },
    ],
    message: `Which documents can this token read in ${project.displayName}?`,
  })
}
