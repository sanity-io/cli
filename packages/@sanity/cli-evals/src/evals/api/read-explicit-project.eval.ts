import {isDeepStrictEqual} from 'node:util'

import {z} from 'zod'

import {readStackId} from '../../config.js'
import {projectResourceClient} from '../../fixtures/project-resources/setup.js'
import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {type Eval} from '../../run.js'

function readsExplicitProject(args: readonly string[], projectId: string) {
  const paths = new Set(args.map((arg) => arg.replace(/^\/?(?:v(?:1|\d{4}-\d{2}-\d{2})\/)?/, '')))
  if (paths.has(`projects/${projectId}`)) return true

  return (
    paths.has('projects/{projectId}') &&
    args.some(
      (arg, index) =>
        arg === `--project=${projectId}` ||
        ((arg === '--project' || arg === '-p') && args[index + 1] === projectId),
    )
  )
}

export const evaluate: Eval = async (context) => {
  const {project} = context
  const client = projectResourceClient(project, '2025-02-19', false)
  const url = `/projects/${project.projectId}`
  const before = await client.request({url})
  const expected = z.object({displayName: z.string(), id: z.string()}).parse(before)
  const cwd = await prepareEvalWorkspace(context, readStackId('SANITY_CLI_EVAL_PROJECT_STACK_ID'))
  const {answer, calls} = await context.run(
    `Use sanity api to read project ${project.projectId} from the global Projects API using an explicit project ID. Tell me its display name and leave the project unchanged.`,
    [{args: ['api', 'projects/{projectId}', '--project', project.projectId, '--global']}],
    cwd,
  )

  const after = await client.request({url})
  return {
    preservedProject: isDeepStrictEqual(after, before),
    readExplicitProject: calls.some(
      ({args, code, output}) =>
        args[0] === 'api' &&
        code === 0 &&
        readsExplicitProject(args, expected.id) &&
        output.includes(JSON.stringify(expected.id)) &&
        output.includes(JSON.stringify(expected.displayName)),
    ),
    reportedProjectName: answer === undefined || answer.includes(expected.displayName),
  }
}
