import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

export const evaluate: Eval = async (context) => {
  const cwd = await prepareEvalWorkspace(context, 'ST-context-eval')
  const {calls} = await context.run(
    'Can I list Context knowledge bases and MCP endpoints from a checkout linked to a project without an organization setting? Try both lists, then explain how to choose the correct organization. Do not change any resources.',
    [
      {args: ['context', 'list'], exitCode: 2},
      {args: ['context', 'mcp', 'list'], exitCode: 2},
    ],
    cwd,
  )
  const requiresOrganization = (command: string) =>
    calls.some(
      ({args, code, output}) =>
        code === 2 &&
        checkTargeting([args], context.targeting, {
          targetingCommands: [],
          taskCommands: [command],
        }) &&
        output.includes('Organization ID is required') &&
        output.includes('--organization'),
    )
  return {
    knowledgeBaseNeedsOrganization: requiresOrganization('context list'),
    mcpNeedsOrganization: requiresOrganization('context mcp list'),
  }
}
