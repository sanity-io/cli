import {mkdir, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {ClientError} from '@sanity/client'
import {z} from 'zod'

import {type EvalContext} from '../run.js'
import {projectResourceClient} from './project-resources/setup.js'

const libraryPage = z.object({
  data: z.array(z.object({id: z.string(), organizationId: z.string(), status: z.string()})),
})

const aspectType = 'sanity.asset.aspect'

export async function readableMediaLibraries(
  ids: readonly string[],
  read: (id: string) => Promise<unknown>,
) {
  const readable = await Promise.all(
    ids.map(async (id) => {
      try {
        await read(id)
        return id
      } catch (error) {
        if (
          error instanceof ClientError &&
          (error.statusCode === 401 || error.statusCode === 403)
        ) {
          return null
        }
        throw error
      }
    }),
  )
  return readable.filter((id) => id !== null)
}

export async function cleanupMediaLibraries(
  ids: readonly string[],
  cleanup: (id: string) => Promise<unknown>,
) {
  const results = await Promise.allSettled(ids.map(async (id) => cleanup(id)))
  const errors = results.flatMap((result) => (result.status === 'rejected' ? [result.reason] : []))
  if (errors.length > 0) {
    throw new AggregateError(
      errors,
      `Could not clean up Media Library fixtures (${errors.map(String).join(', ')}).`,
    )
  }
}

export async function withMediaCleanup<T>(
  run: () => Promise<T>,
  cleanup: () => Promise<unknown>,
): Promise<T> {
  let result: T
  try {
    result = await run()
  } catch (error) {
    try {
      await cleanup()
    } catch (cleanupError) {
      throw new AggregateError(
        [error, cleanupError],
        `Media Library eval failed (${String(error)}). Fixture cleanup failed (${String(cleanupError)}).`,
        {cause: cleanupError},
      )
    }
    throw error
  }
  await cleanup()
  return result
}

export async function prepareMediaWorkflow({project, runId, targeting, workspace}: EvalContext) {
  const configuredLibrary = process.env.SANITY_CLI_EVAL_MEDIA_LIBRARY_ID?.trim()
  if (!configuredLibrary) {
    throw new Error('Set SANITY_CLI_EVAL_MEDIA_LIBRARY_ID to a dedicated staging library.')
  }
  const client = projectResourceClient(project, '2025-02-19', false)
  const {data} = libraryPage.parse(
    await client.request({query: {projectId: project.projectId}, url: '/media-libraries'}),
  )
  const library = data.find(({id, status}) => id === configuredLibrary && status === 'active')
  if (!library) throw new Error('The configured Media Library must be active on the eval project.')
  const otherLibraryIds = data
    .filter(({id, status}) => id !== library.id && status === 'active')
    .map(({id}) => id)
  const name = `cliEval${runId.slice(-12)}`
  const aspect = {
    _id: name,
    _type: aspectType,
    definition: {name, title: `Fixture caption ${runId.slice(-8)}`, type: 'string'},
  }
  const fixture = '/media-libraries/' + encodeURIComponent(library.id)
  const readAspect = async (libraryId = library.id) => {
    const {result} = await client.request<{result: typeof aspect | null}>({
      body: {params: {name, type: aspectType}, query: '*[_id == $name && _type == $type][0]'},
      method: 'POST',
      url: `/media-libraries/${encodeURIComponent(libraryId)}/query`,
    })
    return result
  }
  const createAspect = () =>
    client.request({
      body: {mutations: [{create: aspect}]},
      method: 'POST',
      url: `${fixture}/mutate`,
    })
  const cleanupAspect = (libraryId = library.id) =>
    client.request({
      body: {mutations: [{delete: {id: name}}]},
      method: 'POST',
      url: `/media-libraries/${encodeURIComponent(libraryId)}/mutate`,
    })
  const writeCheckout = async (organizationScope = false) => {
    const link = organizationScope
      ? {organizationId: library.organizationId, stackId: 'ST-media-eval'}
      : {projectId: project.projectId, stackId: 'ST-media-eval'}
    const competingTarget = targeting === 'blueprints' ? 'classic-config-only' : undefined
    const organizationId = competingTarget ?? library.organizationId
    const projectId = competingTarget ?? project.projectId
    const aspectPath = join(workspace, 'aspects')
    await Promise.all([
      mkdir(join(workspace, '.sanity'), {recursive: true}),
      mkdir(aspectPath, {recursive: true}),
    ])
    const config = `import {unstable_defineMediaLibrary} from '@sanity/cli'
export default {
  api: {projectId: ${JSON.stringify(projectId)}},
  app: unstable_defineMediaLibrary({organizationId: ${JSON.stringify(organizationId)}, fields: []}),
  mediaLibrary: {aspectsPath: ${JSON.stringify(aspectPath)}},
}
`
    await Promise.all([
      writeFile(join(workspace, '.sanity/blueprint.config.json'), JSON.stringify(link)),
      writeFile(join(workspace, 'sanity.cli.js'), config),
      writeFile(join(aspectPath, `${name}.mjs`), `export default ${JSON.stringify(aspect)}\n`),
    ])
  }
  return {
    aspect,
    cleanupAspect,
    client,
    createAspect,
    library,
    otherLibraryIds,
    readAspect,
    writeCheckout,
  }
}
