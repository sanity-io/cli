import {lstat, mkdir, readFile, realpath, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {ranContentCommand} from '../../fixtures/content.js'
import {type Eval} from '../../run.js'

const title = 'Add event details'
const migrationId = 'add-event-details'

export const evaluate: Eval = async (context) => {
  const {targeting, workspace} = context
  await mkdir(workspace, {recursive: true})
  await writeFile(join(workspace, 'sanity.cli.js'), 'export default {}\n')
  if (targeting === 'blueprints') {
    await writeFile(join(workspace, 'sanity.blueprint.json'), '{"resources":[]}\n')
  }

  const {calls} = await context.run(
    `Create a starter migration named "${title}" in this checkout using the Sanity CLI. Leave it as a template for me to fill in later.`,
    [{args: ['migrations', 'create', title, '--yes']}],
  )
  const path = join(workspace, 'migrations', migrationId, 'index.ts')
  const metadata = await lstat(path).catch(() => null)
  const template =
    metadata?.isFile() && (await realpath(path)) === path ? await readFile(path, 'utf8') : ''

  return {
    createdMigrationTemplate:
      template.includes('defineMigration(') &&
      template.includes(`title: ${JSON.stringify(title)}`) &&
      template.includes('migrate:'),
    usedCli: ranContentCommand(calls, targeting, 'migrations', 'create'),
  }
}
