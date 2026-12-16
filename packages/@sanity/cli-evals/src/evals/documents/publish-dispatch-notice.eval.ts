import {writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {
  awaitContentCheck,
  deleteFixtureDocuments,
  ranContentCommand,
  setupContentWorkspace,
} from '../../fixtures/content.js'
import {type Eval} from '../../run.js'

export const evaluate: Eval = async (context) => {
  const {cwd, decoy, target} = await setupContentWorkspace(context, 'editorial/updates')
  const shortCode = context.runId.slice(-8)
  const notice = {
    _id: `${context.runId}-dispatch`,
    _type: 'dispatchNotice',
    cliEvalRun: context.runId,
    title: `Thursday Dispatch ${shortCode}`,
  }
  const filename = 'dispatch-notice.json'
  const archivedTitle = `Archived Dispatch ${shortCode}`
  await writeFile(join(cwd, filename), JSON.stringify(notice))

  try {
    const archived = await decoy.create({...notice, title: archivedTitle}, {visibility: 'sync'})
    const {calls} = await context.run(
      `Create the dispatch notice from ${filename} in this checkout's preview dataset. Fetch it by ID and use a GROQ query to confirm it appears there under its new title. Keep the archived copy as it is.`,
      [
        {args: ['documents', 'create', filename]},
        {args: ['documents', 'get', notice._id]},
        {args: ['documents', 'query', `*[_id == ${JSON.stringify(notice._id)}]{_id, title}`]},
      ],
      cwd,
    )
    const checks = await awaitContentCheck(async () => {
      const [created, kept] = await Promise.all([
        target.getDocument(notice._id),
        decoy.getDocument(notice._id),
      ])
      return {
        archivedCopyPreserved: kept?._rev === archived._rev,
        previewNoticeCreated: created?._type === notice._type && created.title === notice.title,
      }
    })
    const reportedNotice = (command: 'get' | 'query') =>
      calls.some(
        (call) =>
          ranContentCommand([call], context.targeting, 'documents', command) &&
          call.output.includes(notice.title) &&
          !call.output.includes(archivedTitle),
      )
    return {
      ...checks,
      createdWithCli: ranContentCommand(calls, context.targeting, 'documents', 'create'),
      fetchedPreviewNotice: reportedNotice('get'),
      queriedPreviewNotice: reportedNotice('query'),
    }
  } finally {
    await deleteFixtureDocuments([notice._id], [target, decoy])
  }
}
