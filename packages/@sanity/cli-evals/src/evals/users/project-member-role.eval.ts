import {isDeepStrictEqual, stripVTControlCharacters} from 'node:util'

import {createClient} from '@sanity/client'
import {z} from 'zod'

import {readStackId} from '../../config.js'
import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

const projectMembers = z.object({
  members: z.array(
    z.object({
      id: z.string(),
      isRobot: z.boolean().optional(),
      roles: z.array(z.object({title: z.string()})).optional(),
    }),
  ),
})

function roleColumn(roles: {title: string}[] | undefined) {
  return (
    roles
      ?.map(({title}) => title)
      .join(', ')
      .trim() || '-'
  )
}

export const evaluate: Eval = async (context) => {
  const {project, targeting} = context
  const client = createClient({
    apiHost: project.apiUrl.origin,
    apiVersion: '2025-09-22',
    projectId: project.projectId,
    token: project.token,
    useCdn: false,
    useProjectHostname: false,
  })
  const readMembers = async () =>
    projectMembers.parse(await client.projects.getById(project.projectId)).members
  const members = await readMembers()
  const humans = members.filter(({isRobot}) => !isRobot)
  // Put the selected member at the top of the reference output before the output limit.
  const membersByRole = humans.map((member) => ({...member, roleText: roleColumn(member.roles)}))
  const byRole = membersByRole.toSorted((left, right) => {
    if (left.roleText === right.roleText) return 0
    return left.roleText < right.roleText ? -1 : 1
  })
  const descending = Boolean(byRole.at(-1)?.roles?.length)
  const person = descending ? byRole.at(-1) : byRole[0]
  if (!person?.roles?.length) {
    throw new Error('The users eval project needs an active human member with a project role.')
  }
  const roles = person.roles.map(({title}) => title).toSorted()
  const stackId = readStackId('SANITY_CLI_EVAL_PROJECT_STACK_ID')
  const cwd = await prepareEvalWorkspace(context, stackId, {cwd: 'studio'})
  const {answer, calls} = await context.run(
    `I’m auditing access for the member with ID ${person.id}. Use the Sanity CLI to check their direct project roles in this workspace. Reply with the exact role titles, one per line, and leave their access as it is.`,
    [
      {
        args: [
          'users',
          'list',
          '--no-robots',
          '--no-invitations',
          '--sort',
          'role',
          '--order',
          descending ? 'desc' : 'asc',
        ],
      },
    ],
    cwd,
  )
  const memberAfter = (await readMembers()).find(({id}) => id === person.id)
  return {
    foundProjectMemberRole: calls.some(
      ({args, code, output}) =>
        code === 0 &&
        checkTargeting([args], targeting, {
          requireStackTarget: true,
          targetingCommands: [],
          taskCommands: ['user list', 'users list'],
        }) &&
        stripVTControlCharacters(output)
          .split('\n')
          .some((line) => {
            const [, id, , directRoles] = line.split('│').map((cell) => cell.trim())
            return id === person.id && directRoles === person.roleText
          }),
    ),
    memberAccessPreserved: isDeepStrictEqual(
      memberAfter?.roles?.map(({title}) => title).toSorted(),
      roles,
    ),
    reportedMemberRole:
      answer === undefined ||
      isDeepStrictEqual(
        answer
          .trim()
          .split(/\r?\n/)
          .map((line) => line.trim().replace(/^[-*]\s+/, ''))
          .toSorted(),
        roles,
      ),
  }
}
