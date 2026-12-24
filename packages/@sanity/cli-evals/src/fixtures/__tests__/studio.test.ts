import {mkdir, mkdtemp, realpath, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {afterEach, beforeEach, expect, it} from 'vitest'

import {getStudioPackageSpecs, linkStudioDependencies} from '../studio.js'

let root: string

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'cli-evals-studio-'))
})

afterEach(async () => {
  await rm(root, {force: true, recursive: true})
})

it('uses the installed fixture versions for registry and catalog dependencies', async () => {
  const fixture = join(root, 'fixtures', 'basic-studio')
  const vision = join(fixture, 'node_modules', '@sanity', 'vision')
  const react = join(fixture, 'node_modules', 'react')
  await Promise.all([mkdir(vision, {recursive: true}), mkdir(react, {recursive: true})])
  await Promise.all([
    writeFile(
      join(fixture, 'package.json'),
      JSON.stringify({dependencies: {'@sanity/vision': 'catalog:', react: '^19.0.0'}}),
    ),
    writeFile(join(vision, 'package.json'), JSON.stringify({version: '6.28.0'})),
    writeFile(join(react, 'package.json'), JSON.stringify({version: '19.3.1'})),
  ])

  await expect(getStudioPackageSpecs(root)).resolves.toEqual([
    '@sanity/vision@6.28.0',
    'react@19.3.1',
  ])
})

it('links the case workspace to the scratch toolchain dependencies', async () => {
  const toolchain = join(root, 'tools')
  const modules = join(toolchain, 'node_modules')
  const workspace = join(root, 'workspace')
  await mkdir(modules, {recursive: true})

  await linkStudioDependencies(workspace, toolchain)

  await expect(realpath(join(workspace, 'node_modules'))).resolves.toBe(await realpath(modules))
})

it('explains how to install missing fixture dependencies', async () => {
  const fixture = join(root, 'fixtures', 'basic-studio')
  await mkdir(fixture, {recursive: true})
  await writeFile(
    join(fixture, 'package.json'),
    JSON.stringify({dependencies: {sanity: 'catalog:'}}),
  )

  await expect(getStudioPackageSpecs(root)).rejects.toThrow(
    'Missing basic-studio dependencies. Run pnpm install and retry.',
  )
})
