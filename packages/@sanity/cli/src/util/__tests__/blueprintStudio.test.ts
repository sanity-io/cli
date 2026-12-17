import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {afterEach, beforeEach, describe, expect, test} from 'vitest'

import {findBlueprintStudio} from '../blueprintStudio.js'

const BLUEPRINT = `export default () => ({
  resources: [
    {type: 'sanity.project', name: 'project'},
    {type: 'sanity.project.dataset', name: 'production', root: 'apps/data'},
    {type: 'sanity.studio', name: 'blog', root: './apps/blog', title: 'Blog'},
    {type: 'sanity.studio', name: 'shop', root: 'apps/shop', title: 'Shop'},
  ],
})
`

let repo: string

beforeEach(async () => {
  repo = await mkdtemp(path.join(tmpdir(), 'blueprint-studio-'))
  await mkdir(path.join(repo, '.git'))
})

afterEach(async () => {
  await rm(repo, {force: true, recursive: true})
})

async function folder(relativePath: string) {
  const directory = path.join(repo, relativePath)
  await mkdir(directory, {recursive: true})
  return directory
}

describe('findBlueprintStudio', () => {
  test('reports a missing blueprint file', async () => {
    await expect(findBlueprintStudio(await folder('apps/blog'))).resolves.toStrictEqual({
      status: 'missing',
    })
  })

  test('finds the defineStudio whose root is the studio folder', async () => {
    await writeFile(path.join(repo, 'sanity.blueprint.ts'), BLUEPRINT)

    await expect(findBlueprintStudio(await folder('apps/shop'))).resolves.toStrictEqual({
      blueprintPath: path.join(repo, 'sanity.blueprint.ts'),
      status: 'loaded',
      studio: {name: 'shop', root: 'apps/shop', title: 'Shop', type: 'sanity.studio'},
    })
    await expect(findBlueprintStudio(await folder('apps/blog'))).resolves.toMatchObject({
      studio: {name: 'blog'},
    })
  })

  test('finds no studio for a folder the blueprint does not declare as a studio', async () => {
    await writeFile(path.join(repo, 'sanity.blueprint.ts'), BLUEPRINT)

    for (const relativePath of ['apps/other', 'apps/data', 'apps']) {
      await expect(findBlueprintStudio(await folder(relativePath))).resolves.toStrictEqual({
        blueprintPath: path.join(repo, 'sanity.blueprint.ts'),
        status: 'loaded',
        studio: undefined,
      })
    }
  })

  test('reports a blueprint that fails to load, with the error', async () => {
    await writeFile(
      path.join(repo, 'sanity.blueprint.ts'),
      `throw new Error('PROJECT_ID is not set')\nexport default () => ({resources: []})\n`,
    )

    const lookup = await findBlueprintStudio(await folder('apps/blog'))

    expect(lookup).toMatchObject({
      blueprintPath: path.join(repo, 'sanity.blueprint.ts'),
      status: 'unreadable',
    })
    expect(lookup.status === 'unreadable' && lookup.error).toContain('PROJECT_ID is not set')
  })
})
