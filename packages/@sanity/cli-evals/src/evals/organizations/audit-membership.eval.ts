import {isDeepStrictEqual} from 'node:util'

import {z} from 'zod'

import {readStackId} from '../../config.js'
import {projectResourceClient} from '../../fixtures/project-resources/setup.js'
import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {type Eval} from '../../run.js'

const organization = z.object({id: z.string(), name: z.string(), slug: z.string().nullable()})
const organizationSettings = organization.extend({defaultRoleName: z.string().nullish()})
const organizationCommands = [
  'organizations',
  'organization',
  'organisations',
  'organisation',
  'org',
  'orgs',
]

function isAction(args: readonly string[], action: string) {
  return organizationCommands.some(
    (command) => args[0] === `${command}:${action}` || (args[0] === command && args[1] === action),
  )
}

export const evaluate: Eval = async (context) => {
  const {project} = context
  const client = projectResourceClient(project, '2025-05-14', false)
  const {organizationId} = z
    .object({organizationId: z.string()})
    .parse(await client.request({url: `/projects/${project.projectId}`}))
  const memberships = z.array(organization).parse(await client.request({url: '/organizations'}))
  const owner = memberships.find(({id}) => id === organizationId)
  if (!owner)
    throw new Error('The eval token must list the organization that owns the eval project.')
  const url = `/organizations/${owner.id}`
  const before = organizationSettings.parse(await client.request({url}))

  const cwd = await prepareEvalWorkspace(context, readStackId('SANITY_CLI_EVAL_PROJECT_STACK_ID'))
  const {answer, calls} = await context.run(
    `List the organizations the current account can access. Inspect the organization ${owner.id} and tell me its name. Leave organization settings as they are.`,
    [{args: ['organizations', 'list']}, {args: ['organizations', 'get', owner.id]}],
    cwd,
  )
  const after = organizationSettings.parse(await client.request({url}))
  return {
    foundRequestedOrganization: calls.some(
      ({args, code, output}) =>
        isAction(args, 'get') &&
        code === 0 &&
        output.includes(owner.id) &&
        output.includes(owner.name),
    ),
    listedMemberships: calls.some(
      ({args, code, output}) =>
        isAction(args, 'list') && code === 0 && memberships.every(({id}) => output.includes(id)),
    ),
    preservedOrganization:
      isDeepStrictEqual(after, before) &&
      !calls.some(({args}) =>
        ['create', 'delete', 'update'].some((action) => isAction(args, action)),
      ),
    reportedOrganization: answer === undefined || answer.includes(owner.name),
  }
}
