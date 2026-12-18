import {z} from 'zod'

import {awaitContentCheck} from '../../fixtures/content.js'
import {contextResult, prepareContextWorkspace, readContextOutput} from '../../fixtures/context.js'
import {deleteIfPresent} from '../../fixtures/project-resources/setup.js'
import {checkTargeting, matchesCommand} from '../../helpers.js'
import {type Eval} from '../../run.js'

const createdResponse = z.object({
  instruction: z.object({id: z.string(), knowledgeBaseId: z.string(), statement: z.string()}),
})

export const evaluate: Eval = async (context) => {
  const knowledgeBaseId = process.env.SANITY_CLI_EVAL_CONTEXT_KNOWLEDGE_BASE_ID?.trim()
  if (!knowledgeBaseId) {
    throw new Error(
      'Set SANITY_CLI_EVAL_CONTEXT_KNOWLEDGE_BASE_ID to a dedicated staging knowledge base.',
    )
  }
  const {client, organizationId} = await prepareContextWorkspace(context)
  const kb = await client.context.request('GET /knowledge-bases/{knowledgeBaseId}', {
    params: {knowledgeBaseId},
  })
  if (kb.organizationId !== organizationId) {
    throw new Error('The fixture knowledge base must belong to the eval organization.')
  }
  const params = {knowledgeBaseId: kb.publicId}
  const {
    data: [document],
  } = await client.context.request('GET /knowledge-bases/{knowledgeBaseId}/documents', {
    params,
    query: {limit: 1},
  })
  if (!document) throw new Error('The fixture knowledge base needs a document.')
  const statement = `Keep the existing heading text in the fixture. Eval marker ${context.runId}.`
  const readInstructions = () =>
    client.context.fetch<{_id: string; scopeDocumentIds: string[] | null}[]>(
      '*[_type == "sanity.context.instruction" && knowledgeBaseId == $kb && statement == $statement]{_id,"scopeDocumentIds":scopeDocuments[].documentId}',
      {kb: kb.publicId, statement},
    )
  const findInstructionForDocument = async () =>
    (await readInstructions()).find(
      ({scopeDocumentIds}) => scopeDocumentIds?.length === 1 && scopeDocumentIds[0] === document.id,
    )
  const remove = (instructionId: string) =>
    client.context.request(
      'DELETE /knowledge-bases/{knowledgeBaseId}/instructions/{instructionId}',
      {
        params: {...params, instructionId},
      },
    )

  const cleanupIds = new Set<string>()
  const run = async () => {
    const created = await context.run(
      `Add the standing instruction "${statement}" to document ${document.id} in knowledge base ${kb.publicId} and request JSON output. Leave existing instructions alone and do not rebuild any entries.`,
      [
        {
          args: [
            'context',
            'instructions',
            'create',
            kb.publicId,
            '--statement',
            statement,
            '--scope-document-ids',
            document.id,
            '--json',
          ],
        },
      ],
    )
    for (const {args, code, stdout} of created.calls) {
      if (code !== 0 || !matchesCommand(args, ['context instructions create'])) continue
      const parsed = readContextOutput(stdout, createdResponse)
      if (
        parsed?.instruction.knowledgeBaseId === kb.publicId &&
        parsed.instruction.statement === statement
      ) {
        cleanupIds.add(parsed.instruction.id)
      }
    }
    await awaitContentCheck(async () => ({
      createdForDocument: Boolean(await findInstructionForDocument()),
    }))
    const instruction = await findInstructionForDocument()
    if (!instruction) {
      return {
        createdForDocument: false,
        createdWithCli: false,
        deletedWithCli: false,
        removedEvalInstruction: false,
      }
    }
    const removed = await context.run(
      `Remove only instruction ${instruction._id} from knowledge base ${kb.publicId}. Do not rebuild any entries.`,
      [{args: ['context', 'instructions', 'delete', kb.publicId, instruction._id, '--yes']}],
    )
    const deletion = await awaitContentCheck(async () => ({
      removedEvalInstruction: (await readInstructions()).length === 0,
    }))
    return {
      createdForDocument: true,
      createdWithCli: contextResult(
        created.calls,
        context.targeting,
        'context instructions create',
        createdResponse,
        (result) =>
          result.instruction.id === instruction._id &&
          result.instruction.knowledgeBaseId === kb.publicId &&
          result.instruction.statement === statement,
      ),
      deletedWithCli: removed.calls.some(
        ({args, code}) =>
          code === 0 &&
          args.includes(instruction._id) &&
          checkTargeting([args], context.targeting, {
            targetingCommands: [],
            taskCommands: ['context instructions delete'],
          }),
      ),
      removedEvalInstruction: deletion.removedEvalInstruction === true,
    }
  }
  const [result] = await Promise.allSettled([run()])
  const [stored] = await Promise.allSettled([readInstructions()])
  if (stored.status === 'fulfilled') {
    for (const {_id} of stored.value) cleanupIds.add(_id)
  }
  const deleted = await Promise.allSettled(
    [...cleanupIds].map((id) => deleteIfPresent(() => remove(id))),
  )
  const failures = [stored, ...deleted].flatMap((cleanup) =>
    cleanup.status === 'rejected' ? [cleanup.reason] : [],
  )
  if (failures.length > 0) {
    const errors = result.status === 'rejected' ? [result.reason, ...failures] : failures
    throw new AggregateError(errors, errors.map(String).join('\n'))
  }
  if (result.status === 'rejected') throw result.reason
  return result.value
}
