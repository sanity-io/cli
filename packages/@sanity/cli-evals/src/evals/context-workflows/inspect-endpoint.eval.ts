import {z} from 'zod'

import {contextResult, prepareContextWorkspace} from '../../fixtures/context.js'
import {type Eval} from '../../run.js'

const endpointSchema = z.object({
  id: z.string(),
  name: z.string(),
  organizationId: z.string(),
  title: z.string(),
})
const endpointRecord = z.object({publicId: z.string(), title: z.string()})

export const evaluate: Eval = async (context) => {
  const name = process.env.SANITY_CLI_EVAL_CONTEXT_ENDPOINT?.trim()
  if (!name) throw new Error('Set SANITY_CLI_EVAL_CONTEXT_ENDPOINT to a staging fixture endpoint.')
  const {client, organizationId} = await prepareContextWorkspace(context)
  const expected = await client.context.fetch<{publicId: string; title: string} | null>(
    '*[_type == "sanity.context.mcp" && organizationId == $org && name == $name][0]{publicId, title}',
    {name, org: organizationId},
  )
  if (!expected) throw new Error('The configured Context MCP endpoint is missing or unreadable.')

  const query = '*[_type == "sanity.context.mcp" && name == $name]{publicId, title}'
  const {answer, calls} = await context.run(
    `Use this checkout to find the Context MCP endpoint named "${name}". Inspect it with the CLI, confirm the same record through a Context query, and report its ID and title.`,
    [
      {args: ['context', 'mcp', 'list', '--json']},
      {args: ['context', 'mcp', 'get', name, '--json']},
      {args: ['context', 'query', query, '--params', JSON.stringify({name}), '--json']},
    ],
  )
  const matches = (endpoint: z.infer<typeof endpointSchema>) =>
    endpoint.id === expected.publicId &&
    endpoint.organizationId === organizationId &&
    endpoint.name === name &&
    endpoint.title === expected.title
  return {
    foundFromCheckout: contextResult(
      calls,
      context.targeting,
      'context mcp list',
      z.array(endpointSchema),
      (data) => data.some((endpoint) => matches(endpoint)),
    ),
    inspectedEndpoint: contextResult(
      calls,
      context.targeting,
      'context mcp get',
      endpointSchema,
      matches,
    ),
    queriedEndpoint: contextResult(
      calls,
      context.targeting,
      'context query',
      z.union([endpointRecord, z.array(endpointRecord)]),
      (result) =>
        (Array.isArray(result) ? result : [result]).some(
          ({publicId, title}) => publicId === expected.publicId && title === expected.title,
        ),
    ),
    reportedEndpoint:
      answer === undefined ||
      (answer.includes(expected.publicId) && answer.includes(expected.title)),
  }
}
