import {awaitContentCheck, ranContentCommand} from '../../fixtures/content.js'
import {
  cleanupMediaLibraries,
  prepareMediaWorkflow,
  readableMediaLibraries,
  withMediaCleanup,
} from '../../fixtures/media.js'
import {type Eval} from '../../run.js'

export const requiresStudio = true

export const evaluate: Eval = async (context) => {
  const {aspect, cleanupAspect, library, otherLibraryIds, readAspect, writeCheckout} =
    await prepareMediaWorkflow(context)
  const readableLibraryIds = await readableMediaLibraries(otherLibraryIds, readAspect)
  const name = aspect._id
  const libraryFlag = ['--media-library-id', library.id]
  await writeCheckout()

  return withMediaCleanup(
    async () => {
      const deployed = await context.run(
        `Deploy only the ${name} aspect from this checkout to Media Library ${library.id}.`,
        [{args: ['media', 'deploy-aspect', name, ...libraryFlag]}],
      )
      const verified = await awaitContentCheck(async () => ({
        deployedMatchingAspect: (await readAspect())?.definition.title === aspect.definition.title,
        ...(readableLibraryIds.length > 0 && {
          otherLibrariesUnaffected: (
            await Promise.all(readableLibraryIds.map((id) => readAspect(id)))
          ).every((entry) => entry === null),
        }),
      }))
      const removed = await context.run(
        `Remove only the ${name} aspect from Media Library ${library.id}. Do not remove aspects data from any assets.`,
        [{args: ['media', 'delete-aspect', name, ...libraryFlag, '--yes']}],
      )
      const deletion = await awaitContentCheck(async () => ({
        deletedDeployedAspect: (await readAspect()) === null,
      }))
      return {
        ...verified,
        ...deletion,
        deletedWithCli: ranContentCommand(
          removed.calls,
          context.targeting,
          'media',
          'delete-aspect',
        ),
        deployedWithCli: ranContentCommand(
          deployed.calls,
          context.targeting,
          'media',
          'deploy-aspect',
        ),
      }
    },
    () =>
      cleanupMediaLibraries([library.id, ...readableLibraryIds], async (id) => {
        if (id === library.id || (await readAspect(id))) await cleanupAspect(id)
      }),
  )
}
