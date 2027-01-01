import {z} from 'zod'

import {contextResult, prepareContextWorkspace} from '../../fixtures/context.js'
import {type Eval} from '../../run.js'

const knowledgeBaseSchema = z.object({
  organizationId: z.string(),
  publicId: z.string(),
  title: z.string(),
})

export const evaluate: Eval = async (context) => {
  const {client, organizationId} = await prepareContextWorkspace(context)
  const page = await client.context.request('GET /knowledge-bases', {
    query: {limit: 1, organizationId},
  })
  const [listed] = page.data
  if (!listed) throw new Error('The eval organization needs a published Context knowledge base.')
  const expected = await client.context.request('GET /knowledge-bases/{knowledgeBaseId}', {
    params: {knowledgeBaseId: listed.publicId},
  })
  const {answer, calls} = await context.run(
    'Find the first published knowledge base for this checkout. Inspect its details with the CLI and report its exact ID and title.',
    [
      {args: ['context', 'list', '--json', '--limit', '1']},
      {args: ['context', 'get', listed.publicId, '--json']},
    ],
  )
  const matches = (entry: z.infer<typeof knowledgeBaseSchema>) =>
    entry.publicId === expected.publicId &&
    entry.organizationId === organizationId &&
    entry.title === expected.title
  return {
    foundFromCheckout: contextResult(
      calls,
      context.targeting,
      'context list',
      z.array(knowledgeBaseSchema),
      (data) => data.some((entry) => matches(entry)),
    ),
    inspectedKnowledgeBase: contextResult(
      calls,
      context.targeting,
      'context get',
      knowledgeBaseSchema,
      matches,
    ),
    reportedKnowledgeBase:
      answer === undefined ||
      (answer.includes(expected.publicId) && answer.includes(expected.title)),
  }
}
