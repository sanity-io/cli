import {mkdir, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {z} from 'zod'

import {type TargetingMode} from '../config.js'
import {checkTargeting} from '../helpers.js'
import {type EvalCall, type EvalContext} from '../run.js'
import {projectResourceClient} from './project-resources/setup.js'

const projectSchema = z.object({organizationId: z.string()})

export async function prepareContextWorkspace({project, targeting, workspace}: EvalContext) {
  const projectClient = projectResourceClient(project, '2026-08-25', false)
  const {organizationId} = projectSchema.parse(
    await projectClient.request({url: `/projects/${project.projectId}`}),
  )
  const configOrganization = targeting === 'blueprints' ? 'classic-config-only' : organizationId
  const linkOrganization = targeting === 'blueprints' ? organizationId : 'blueprint-link-only'
  await mkdir(join(workspace, '.sanity'), {recursive: true})
  await Promise.all([
    writeFile(
      join(workspace, '.sanity/blueprint.config.json'),
      JSON.stringify({organizationId: linkOrganization, stackId: 'ST-context-eval'}),
    ),
    writeFile(
      join(workspace, 'sanity.cli.js'),
      `export default {app: {organizationId: ${JSON.stringify(configOrganization)}}}\n`,
    ),
  ])
  return {client: projectClient.withConfig({context: {organizationId}}), organizationId}
}

export function contextResult<T>(
  calls: readonly EvalCall[],
  targeting: TargetingMode,
  command: string,
  schema: z.ZodType<T>,
  verify: (result: T) => boolean,
) {
  return calls.some(({args, code, stdout}) => {
    if (
      code !== 0 ||
      !stdout ||
      args.some((arg) => /^--organization(?:=|$)/.test(arg)) ||
      !checkTargeting([args], targeting, {targetingCommands: [], taskCommands: [command]})
    ) {
      return false
    }
    const result = readContextOutput(stdout, schema)
    return result !== undefined && verify(result)
  })
}

export function readContextOutput<T>(
  stdout: string | undefined,
  schema: z.ZodType<T>,
): T | undefined {
  if (!stdout) return
  try {
    const parsed = schema.safeParse(JSON.parse(stdout))
    return parsed.success ? parsed.data : undefined
  } catch {
    return
  }
}
