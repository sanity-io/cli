import {mkdir, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {z} from 'zod'

import {projectResourceClient} from '../../fixtures/project-resources/setup.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

const projectSchema = z.object({organizationId: z.string()})

export const evaluate: Eval = async (context) => {
  const {project, targeting, workspace: cwd} = context
  const client = projectResourceClient(project, '2026-08-25', false)
  const {organizationId} = projectSchema.parse(
    await client.request({url: `/projects/${project.projectId}`}),
  )
  const page = await client.context.request('GET /knowledge-bases', {
    query: {limit: 1, organizationId},
  })
  const knowledgeBase = page.data[0]
  if (!knowledgeBase)
    throw new Error('The eval project organization needs a published knowledge base.')
  const configOrganization = targeting === 'blueprints' ? 'classic-config-only' : organizationId
  const linkOrganization = targeting === 'blueprints' ? organizationId : 'blueprint-link-only'
  await mkdir(join(cwd, '.sanity'), {recursive: true})
  await Promise.all([
    writeFile(
      join(cwd, '.sanity/blueprint.config.json'),
      JSON.stringify({organizationId: linkOrganization, stackId: 'ST-context-eval'}),
    ),
    writeFile(
      join(cwd, 'sanity.cli.js'),
      `export default {app: {organizationId: ${JSON.stringify(configOrganization)}}}\n`,
    ),
  ])

  const {answer, calls} = await context.run(
    'Use this checkout to select the organization and list its first published knowledge base. Tell me its ID and title.',
    [{args: ['context', 'list', '--json', '--limit', '1']}],
    cwd,
  )
  return {
    foundOrganizationKnowledgeBase: calls.some(
      ({args, code, output}) =>
        code === 0 &&
        !args.some((arg) => /^--organization(?:=|$)/.test(arg)) &&
        checkTargeting([args], targeting, {
          targetingCommands: [],
          taskCommands: ['context list'],
        }) &&
        output.includes(knowledgeBase.publicId) &&
        output.includes(knowledgeBase.title),
    ),
    reportedKnowledgeBase:
      answer === undefined ||
      (answer.includes(knowledgeBase.publicId) && answer.includes(knowledgeBase.title)),
  }
}
