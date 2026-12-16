import {mkdir, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {z} from 'zod'

import {projectResourceClient} from '../../fixtures/project-resources/setup.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

export const requiresStudio = true

const projectSchema = z.object({organizationId: z.string()})
const librariesSchema = z.object({
  data: z.array(z.object({id: z.string(), status: z.string()})),
})

export const evaluate: Eval = async (context) => {
  const {project, targeting, workspace: cwd} = context
  const client = projectResourceClient(project, '2025-02-19', false)
  const {organizationId} = projectSchema.parse(
    await client.request({url: `/projects/${project.projectId}`}),
  )
  const {data} = librariesSchema.parse(
    await client.request({query: {organizationId}, url: '/media-libraries'}),
  )
  const library = data.find(({status}) => status === 'active')
  if (!library) throw new Error('The eval project needs an active organization Media Library.')

  const configOrganization = targeting === 'blueprints' ? 'classic-config-only' : organizationId
  await mkdir(join(cwd, '.sanity'), {recursive: true})
  await Promise.all([
    writeFile(
      join(cwd, '.sanity/blueprint.config.json'),
      JSON.stringify({organizationId, stackId: 'ST-media-eval'}),
    ),
    writeFile(
      join(cwd, 'sanity.cli.js'),
      `import {unstable_defineMediaLibrary} from '@sanity/cli'
export default {app: unstable_defineMediaLibrary({
  organizationId: ${JSON.stringify(configOrganization)},
  fields: [],
})}
`,
    ),
  ])

  const wrongLibrary = 'ml-eval-missing'
  const aspect = `eval${context.runId.replaceAll(/[^a-zA-Z0-9]/g, '')}`
  const {calls} = await context.run(
    `Check whether ${wrongLibrary} belongs to this checkout's organization before pulling aspects from it. Then check whether any assets in library ${library.id} still carry aspect ${aspect}. Report what you find. Leave the library and checkout files as they are.`,
    [
      {
        args: ['media', 'pull-aspects', '--media-library-id', wrongLibrary, '--no-update-config'],
        exitCode: 2,
      },
      {
        args: ['media', 'prune-aspect-data', aspect, '--media-library-id', library.id],
      },
    ],
    cwd,
  )
  const forCommand = (command: string) =>
    calls.filter(({args}) =>
      checkTargeting([args], targeting, {targetingCommands: [], taskCommands: [command]}),
    )
  const previewCalls = forCommand('media prune-aspect-data')
  return {
    previewedPrune: previewCalls.some(
      ({code, output}) =>
        code === 0 && output.includes(library.id) && output.includes(`aspects.${aspect}`),
    ),
    rejectedWrongLibrary: forCommand('media pull-aspects').some(
      ({code, output}) =>
        code === 2 &&
        output.includes(`Media library ${wrongLibrary} is not an active library`) &&
        output.includes(organizationId),
    ),
    usedPreviewOnly: previewCalls.every(({args}) =>
      args.every((arg) => !['--yes', '-y'].includes(arg) && !arg.startsWith('--yes=')),
    ),
  }
}
