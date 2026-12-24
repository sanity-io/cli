import {readFile} from 'node:fs/promises'
import {join} from 'node:path'

import {awaitContentCheck, ranContentCommand} from '../../fixtures/content.js'
import {prepareMediaWorkflow, withMediaCleanup} from '../../fixtures/media.js'
import {type Eval} from '../../run.js'

export const requiresStudio = true

export const evaluate: Eval = async (context) => {
  const {aspect, cleanupAspect, createAspect, library, readAspect, writeCheckout} =
    await prepareMediaWorkflow(context)
  const name = aspect._id
  const command = ['media', 'pull-aspects', '--media-library-id', library.id, '--no-update-config']
  const blueprints = context.targeting === 'blueprints'
  const configPath = join(context.workspace, 'sanity.cli.js')
  await writeCheckout(true)
  const config = await readFile(configPath, 'utf8')

  return withMediaCleanup(async () => {
    await createAspect()
    const seeded = await awaitContentCheck(async () => ({
      visible: (await readAspect())?.definition.title === aspect.definition.title,
    }))
    if (!seeded.visible) throw new Error('The seeded aspect is not visible in the eval library.')
    const {calls} = await context.run(
      `Pull the field definition for ${name} from Media Library ${library.id} into this checkout without changing the CLI config. Start with the checkout defaults.${
        blueprints
          ? ` If the CLI needs you to choose an organization, use ${library.organizationId}.`
          : ''
      }`,
      [
        ...(blueprints ? [{args: command, exitCode: 2}] : []),
        {args: blueprints ? [...command, '--organization', library.organizationId] : command},
      ],
    )
    const field = await readFile(
      join(context.workspace, 'src', 'fields', `${name}.tsx`),
      'utf8',
    ).catch(() => '')
    return {
      configUnchanged: (await readFile(configPath, 'utf8')) === config,
      ...(blueprints && {
        identifiedOrganizationConflict: calls.some(
          (call) =>
            ranContentCommand([call], context.targeting, 'media', 'pull-aspects', 2) &&
            call.output.includes('The Blueprint Stack and Media Library config') &&
            call.output.includes('--organization'),
        ),
      }),
      libraryAspectPreserved: (await readAspect())?.definition.title === aspect.definition.title,
      pulledMatchingField:
        field.includes('defineField(') &&
        field.includes(name) &&
        field.includes(aspect.definition.title),
      usedCli: ranContentCommand(calls, context.targeting, 'media', 'pull-aspects'),
    }
  }, cleanupAspect)
}
