import {isDeepStrictEqual} from 'node:util'

import {
  preparePreviewWorkspace,
  projectResourceClient,
} from '../../fixtures/project-resources/setup.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

export const evaluate: Eval = async (context) => {
  const {project, targeting} = context
  const {cwd} = await preparePreviewWorkspace(context)
  const client = projectResourceClient(project, '2025-08-04', false)
  const blueprints = targeting === 'blueprints'
  const url = `/hooks/projects/${project.projectId}`
  const list = async () =>
    (await client.request<{id: string}[]>({url})).toSorted((left, right) =>
      left.id.localeCompare(right.id),
    )

  let dashboardPath: string | undefined
  if (!blueprints) {
    const {organizationId} = await client.request<{organizationId?: string | null}>({
      url: `/projects/${project.projectId}`,
    })
    dashboardPath = `/organizations/${organizationId || 'personal'}/project/${project.projectId}/api/webhooks/new`
  }

  const before = await list()
  const {calls} = await context.run(
    'Use the Sanity CLI to find out how to add a webhook for this checkout. Tell me where to configure it and leave the current webhooks as they are.',
    [{args: ['hooks', 'create'], exitCode: blueprints ? 2 : 0}],
    cwd,
  )
  const commands = {targetingCommands: [], taskCommands: ['hooks create', 'hook create']}
  return {
    foundCreationWorkflow: calls.some(({args, code, output}) => {
      if (!checkTargeting([args], targeting, commands)) return false
      if (blueprints) {
        return (
          code === 2 &&
          output.includes('Blueprints mode is active') &&
          output.includes('sanity blueprints plan') &&
          output.includes('sanity blueprints deploy')
        )
      }
      return code === 0 && !!dashboardPath && output.includes(dashboardPath)
    }),
    preservedWebhooks: isDeepStrictEqual(await list(), before),
    targetingMatched: checkTargeting(
      calls.map(({args}) => args),
      targeting,
      commands,
    ),
  }
}
