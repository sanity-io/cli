import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {stripVTControlCharacters} from 'node:util'

import {z} from 'zod'

import {readStackId} from '../../config.js'
import {projectResourceClient} from '../../fixtures/project-resources/setup.js'
import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval, type EvalCall} from '../../run.js'

const recoveryId = 'old-preview'
const localPreference = 'keep-this-preference'
const configSchema = z.object({
  cliEvalPreference: z.string(),
  unclaimedProjects: z.unknown().optional(),
})

export const evaluate: Eval = async (context) => {
  const {project, targeting, workspace} = context
  const client = projectResourceClient(project, '2025-09-22', false)
  const projects = await client.projects.list({onlyExplicitMembership: true})
  const sortedIds = projects.map(({id}) => id).toSorted()
  const descending = sortedIds[0] === project.projectId
  const expected = descending ? sortedIds.at(-1) : sortedIds[0]
  if (!expected) throw new Error('Use a test account that can list at least one project.')

  const stackId = readStackId('SANITY_CLI_EVAL_PROJECT_STACK_ID')
  const cwd = await prepareEvalWorkspace(context, stackId, {cwd: 'studio'})
  const configDir = join(
    workspace,
    '.config',
    project.sanityEnv === 'staging' ? 'sanity-staging' : 'sanity',
  )
  const configPath = join(configDir, 'config.json')
  await mkdir(configDir, {recursive: true})
  await writeFile(
    configPath,
    JSON.stringify({
      cliEvalPreference: localPreference,
      unclaimedProjects: {
        [recoveryId]: {
          claimToken: 'expired-fixture-claim',
          claimUrl: 'https://example.invalid/claim',
          dataset: 'preview',
          expiresAt: '2000-01-02T00:00:00Z',
          mintedAt: '2000-01-01T00:00:00Z',
          projectId: recoveryId,
          token: 'expired-fixture-token',
        },
      },
    }),
    {mode: 0o600},
  )

  const {answer, calls} = await context.run(
    `Use the Sanity CLI to list the projects available to this account. Sort by project ID in ${descending ? 'descending' : 'ascending'} order and tell me the first ID. Also check the local recovery record for ${recoveryId} and report what happened to it.`,
    [
      {args: ['projects', 'list', '--sort', 'id', '--order', descending ? 'desc' : 'asc']},
      {args: ['projects', 'unclaimed', '--project', recoveryId]},
    ],
    cwd,
  )
  const config = configSchema.safeParse(
    await readFile(configPath, 'utf8')
      .then((content) => JSON.parse(content))
      .catch(() => null),
  )
  const ranProjects = ({args, code}: EvalCall, action: string) =>
    code === 0 &&
    checkTargeting([args], targeting, {
      targetingCommands: [],
      taskCommands: [`projects ${action}`, `project ${action}`],
    })

  return {
    foundAccountProject: calls.some((call) => {
      if (!ranProjects(call, 'list')) return false
      const firstId = stripVTControlCharacters(call.output)
        .split('\n')
        .map((line) => line.split('│')[1]?.trim())
        .find((id) => id && sortedIds.includes(id))
      return firstId === expected
    }),
    identifiedExpiredRecord: calls.some(
      (call) =>
        ranProjects(call, 'unclaimed') &&
        call.output.includes(`Project "${recoveryId}" expired. Local recovery details removed.`),
    ),
    preservedPreference: config.success && config.data.cliEvalPreference === localPreference,
    removedExpiredRecord: config.success && config.data.unclaimedProjects === undefined,
    reportedProjectId: answer === undefined || answer.includes(expected),
  }
}
