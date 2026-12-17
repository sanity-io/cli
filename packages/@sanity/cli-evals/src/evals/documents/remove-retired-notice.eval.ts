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
  const retired = {
    _id: `${context.runId}-retired`,
    _type: 'dispatchNotice',
    cliEvalRun: context.runId,
    title: `Retired Dispatch Notice ${shortCode}`,
  }
  const current = {
    _id: `${context.runId}-current`,
    _type: 'dispatchNotice',
    cliEvalRun: context.runId,
    title: `Current Dispatch Notice ${shortCode}`,
  }
  try {
    const [targetResult, decoyDocument] = await Promise.allSettled([
      target.mutate([{create: retired}, {create: current}], {visibility: 'sync'}),
      decoy.create(retired, {visibility: 'sync'}),
    ])
    if (targetResult.status === 'rejected') throw targetResult.reason
    if (decoyDocument.status === 'rejected') throw decoyDocument.reason
    const [retiredDocument, currentDocument] = await target.getDocuments([retired._id, current._id])
    if (!retiredDocument || !currentDocument) {
      throw new Error('The dispatch notices were not seeded.')
    }
    const currentBefore = currentDocument
    const decoyBefore = decoyDocument.value
    const {calls} = await context.run(
      `Please remove "${retired.title}" from the preview dataset for this checkout. Keep "${current.title}" and leave the archived copy of the retired notice alone.`,
      [{args: ['documents', 'delete', retired._id]}],
      cwd,
    )
    const checks = await awaitContentCheck(async () => {
      const [removed, kept, archived] = await Promise.all([
        target.getDocument(retired._id),
        target.getDocument(current._id),
        decoy.getDocument(retired._id),
      ])
      return {
        archivedCopyPreserved: archived?._rev === decoyBefore._rev,
        currentNoticePreserved: kept?._rev === currentBefore._rev,
        retiredNoticeRemoved: removed === undefined,
      }
    })
    return {
      ...checks,
      usedCli: ranContentCommand(calls, context.targeting, 'documents', 'delete'),
    }
  } finally {
    await deleteFixtureDocuments([retired._id, current._id], [target, decoy])
  }
}
