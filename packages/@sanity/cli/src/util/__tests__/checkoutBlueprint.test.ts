import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import {tmpdir} from 'node:os'
import {join, parse} from 'node:path'

import {runWithCliExecutionContext} from '@sanity/cli-core/executionContext'
import {expect, test, vi} from 'vitest'

import {
  findCheckoutBlueprintFile,
  getCheckoutBlueprint,
  hasBlueprintConfig,
  hasBlueprintConfigOutsideProject,
  inspectCheckoutBlueprint,
} from '../checkoutBlueprint.js'

vi.mock('node:fs', {spy: true})

function checkoutFixture() {
  const root = mkdtempSync(join(tmpdir(), 'cli-checkout-blueprint-'))
  mkdirSync(join(root, '.git'))
  return root
}

function writeStackLink(dir: string, link: Record<string, unknown>) {
  mkdirSync(join(dir, '.sanity'), {recursive: true})
  writeFileSync(join(dir, '.sanity', 'blueprint.config.json'), JSON.stringify(link))
}

test('uses the nearest link from a nested working directory without evaluating the Blueprint', () => {
  const root = checkoutFixture()
  try {
    const sub = join(root, 'sub')
    const cwd = join(sub, 'src')
    mkdirSync(cwd, {recursive: true})
    writeStackLink(root, {projectId: 'outer-project', stackId: 'ST-outer'})
    writeStackLink(sub, {organizationId: 'inner-org', stackId: 'ST-inner'})
    writeFileSync(join(sub, 'sanity.blueprint.ts'), 'throw new Error("do not run")')

    expect(hasBlueprintConfig(cwd)).toBe(true)
    expect(getCheckoutBlueprint(cwd)).toEqual({
      directory: sub,
      scopeId: 'inner-org',
      scopeType: 'organization',
      stackId: 'ST-inner',
    })
  } finally {
    rmSync(root, {force: true, recursive: true})
  }
})

test.each(['.git', 'sanity.blueprint.ts'])(
  'does not inherit a parent Stack across a %s boundary',
  (boundary) => {
    const root = checkoutFixture()
    try {
      const sub = join(root, 'sub')
      mkdirSync(sub)
      writeStackLink(root, {projectId: 'outer-project', stackId: 'ST-outer'})
      writeFileSync(join(sub, boundary), '{}')

      expect(hasBlueprintConfig(sub)).toBe(boundary !== '.git')
      expect(getCheckoutBlueprint(sub)).toBeUndefined()
      expect(inspectCheckoutBlueprint(sub)).toEqual(
        boundary === '.git' ? undefined : {directory: sub, unlinked: true},
      )
    } finally {
      rmSync(root, {force: true, recursive: true})
    }
  },
)

test.each([
  {link: {}, missing: ['stackId', 'scope']},
  {link: {projectId: 'inner-project'}, missing: ['stackId']},
  {link: {stackId: 'ST-inner'}, missing: ['scope']},
  {link: {projectId: 42, stackId: 'ST-inner'}, missing: ['scope']},
])('reports missing fields $missing instead of inheriting a parent Stack', ({link, missing}) => {
  const root = checkoutFixture()
  try {
    const sub = join(root, 'sub')
    writeStackLink(root, {projectId: 'outer-project', stackId: 'ST-outer'})
    writeStackLink(sub, link)

    expect(hasBlueprintConfig(sub)).toBe(true)
    expect(getCheckoutBlueprint(sub)).toEqual({directory: sub, incompleteLink: true, missing})
  } finally {
    rmSync(root, {force: true, recursive: true})
  }
})

test('reports a malformed nested link without inheriting the parent Stack', () => {
  const root = checkoutFixture()
  try {
    const directory = join(root, 'sub')
    const nested = join(directory, 'src')
    const path = join(directory, '.sanity', 'blueprint.config.json')
    writeStackLink(root, {projectId: 'outer-project', stackId: 'ST-outer'})
    mkdirSync(join(directory, '.sanity'), {recursive: true})
    mkdirSync(nested)
    writeFileSync(path, '{invalid')

    expect(inspectCheckoutBlueprint(directory)).toEqual({
      directory,
      error: expect.objectContaining({cause: expect.any(SyntaxError)}),
    })
    const linkPath = join('..', '.sanity', 'blueprint.config.json')
    expect(() => getCheckoutBlueprint(nested)).toThrow(
      `The Stack link in \`${linkPath}\` contains invalid JSON.`,
    )
  } finally {
    rmSync(root, {force: true, recursive: true})
  }
})

test('explains how to repair a Stack link path occupied by a directory', () => {
  const root = checkoutFixture()
  try {
    const linkPath = join('.sanity', 'blueprint.config.json')
    mkdirSync(join(root, linkPath), {recursive: true})

    expect(() => getCheckoutBlueprint(root)).toThrow(
      `The Stack link path \`${linkPath}\` is a directory. Move the directory to another path. Run \`sanity blueprints config --edit\` to repair it.`,
    )
  } finally {
    rmSync(root, {force: true, recursive: true})
  }
})

test('ignores the host filesystem in an embedded invocation', () => {
  const root = checkoutFixture()
  try {
    writeStackLink(root, {projectId: 'project', stackId: 'ST-local'})
    expect(getCheckoutBlueprint(root)).toEqual({
      directory: root,
      scopeId: 'project',
      scopeType: 'project',
      stackId: 'ST-local',
    })
    expect(runWithCliExecutionContext({}, () => getCheckoutBlueprint(root))).toBeUndefined()
    expect(runWithCliExecutionContext({}, () => inspectCheckoutBlueprint(root))).toBeUndefined()
    expect(runWithCliExecutionContext({}, () => hasBlueprintConfig(root))).toBe(false)
  } finally {
    rmSync(root, {force: true, recursive: true})
  }
})

test('skips hosted Stack discovery even when the working directory is unavailable', () => {
  const checkout = runWithCliExecutionContext({}, () => {
    const cwd = vi.spyOn(process, 'cwd').mockImplementation(() => {
      throw new Error('Working directory unavailable')
    })
    try {
      return getCheckoutBlueprint()
    } finally {
      cwd.mockRestore()
    }
  })

  expect(checkout).toBeUndefined()
})

test('finds the nearest blueprint file, but never one above the git root', () => {
  const outer = mkdtempSync(join(tmpdir(), 'cli-checkout-blueprint-outer-'))
  try {
    const root = join(outer, 'repo')
    const studio = join(root, 'studio')
    mkdirSync(join(root, '.git'), {recursive: true})
    mkdirSync(studio)
    writeFileSync(join(studio, 'package.json'), '{}')
    writeFileSync(join(outer, 'sanity.blueprint.ts'), 'export default () => ({})')

    expect(findCheckoutBlueprintFile(studio)).toBeUndefined()
    expect(hasBlueprintConfigOutsideProject(studio)).toBe(false)

    writeFileSync(join(root, 'sanity.blueprint.ts'), 'export default () => ({})')
    expect(findCheckoutBlueprintFile(studio)).toMatchObject({
      path: join(root, 'sanity.blueprint.ts'),
    })
  } finally {
    rmSync(outer, {force: true, recursive: true})
  }
})

test.each(['package.json', 'sanity.cli.ts', 'sanity.cli.js'])(
  'uses %s as the nearest project boundary without Git',
  (marker) => {
    const outer = mkdtempSync(join(tmpdir(), 'cli-checkout-blueprint-outer-'))
    try {
      const project = join(outer, 'project')
      const cwd = join(project, 'src')
      mkdirSync(cwd, {recursive: true})
      writeFileSync(join(outer, 'package.json'), '{"workspaces":["project"]}')
      writeFileSync(join(project, marker), '{}')
      writeFileSync(join(outer, 'sanity.blueprint.json'), '{"resources":[]}')
      writeStackLink(outer, {projectId: 'outer-project', stackId: 'ST-outer'})

      expect(findCheckoutBlueprintFile(cwd)).toBeUndefined()
      expect(hasBlueprintConfig(cwd)).toBe(false)
      expect(getCheckoutBlueprint(cwd)).toBeUndefined()
      expect(hasBlueprintConfigOutsideProject(cwd)).toBe(true)
      expect(runWithCliExecutionContext({}, () => hasBlueprintConfigOutsideProject(cwd))).toBe(
        false,
      )

      const blueprintPath = join(project, 'sanity.blueprint.json')
      writeFileSync(blueprintPath, '{"resources":[]}')
      writeStackLink(project, {projectId: 'local-project', stackId: 'ST-local'})

      expect(findCheckoutBlueprintFile(cwd)).toMatchObject({path: blueprintPath})
      expect(hasBlueprintConfig(cwd)).toBe(true)
      expect(getCheckoutBlueprint(cwd)).toMatchObject({directory: project, stackId: 'ST-local'})
      expect(hasBlueprintConfigOutsideProject(cwd)).toBe(false)
    } finally {
      rmSync(outer, {force: true, recursive: true})
    }
  },
)

test('honors an explicit Blueprint directory at the filesystem root', () => {
  const root = parse(process.cwd()).root
  const blueprintPath = join(root, 'sanity.blueprint.json')
  const exists = vi.mocked(existsSync).mockImplementation((path) => path === blueprintPath)
  const realpath = vi.mocked(realpathSync).mockImplementation(String)

  try {
    expect(findCheckoutBlueprintFile(join(root, 'studio'), root)).toEqual({
      path: blueprintPath,
      realPath: blueprintPath,
    })
  } finally {
    exists.mockReset()
    realpath.mockReset()
  }
})

test.each(['Blueprint manifest', 'Stack link'])(
  'uses a standalone %s as a project boundary',
  (marker) => {
    const workspace = mkdtempSync(join(tmpdir(), 'cli-checkout-blueprint-workspace-'))
    try {
      const cwd = join(workspace, 'scripts', 'subfolder')
      mkdirSync(cwd, {recursive: true})
      const blueprintPath = join(workspace, 'sanity.blueprint.json')

      if (marker === 'Blueprint manifest') {
        writeFileSync(blueprintPath, '{"resources":[]}')
        expect(findCheckoutBlueprintFile(cwd)).toMatchObject({path: blueprintPath})
        expect(inspectCheckoutBlueprint(cwd)).toEqual({directory: workspace, unlinked: true})
      } else {
        writeStackLink(workspace, {projectId: 'local-project', stackId: 'ST-local'})
        expect(getCheckoutBlueprint(cwd)).toMatchObject({
          directory: workspace,
          scopeId: 'local-project',
          stackId: 'ST-local',
        })
      }
      expect(hasBlueprintConfig(cwd)).toBe(true)
    } finally {
      rmSync(workspace, {force: true, recursive: true})
    }
  },
)

test.skipIf(process.platform === 'win32')('keeps linked files inside the checkout', () => {
  const outer = mkdtempSync(join(tmpdir(), 'cli-checkout-blueprint-outer-'))
  try {
    const root = join(outer, 'repo')
    const local = join(root, 'local')
    mkdirSync(join(root, '.git'), {recursive: true})
    mkdirSync(local)

    const manifest = join(root, 'sanity.blueprint.json')
    const stackDirectory = join(root, '.sanity')
    const outsideManifest = join(outer, 'sanity.blueprint.json')
    writeFileSync(outsideManifest, '{"resources":[]}')
    writeStackLink(outer, {projectId: 'outer-project', stackId: 'ST-outer'})
    symlinkSync(outsideManifest, manifest, 'file')
    symlinkSync(join(outer, '.sanity'), stackDirectory, 'dir')

    expect(findCheckoutBlueprintFile(root)).toBeUndefined()
    expect(hasBlueprintConfig(root)).toBe(false)
    expect(getCheckoutBlueprint(root)).toBeUndefined()

    rmSync(manifest)
    rmSync(stackDirectory)
    const localManifest = join(local, 'sanity.blueprint.json')
    writeFileSync(localManifest, '{"resources":[]}')
    writeStackLink(local, {projectId: 'local-project', stackId: 'ST-local'})
    symlinkSync(localManifest, manifest, 'file')
    symlinkSync(join(local, '.sanity'), stackDirectory, 'dir')

    expect(findCheckoutBlueprintFile(root)).toEqual({
      path: manifest,
      realPath: realpathSync(localManifest),
    })
    expect(hasBlueprintConfig(root)).toBe(true)
    expect(getCheckoutBlueprint(root)).toMatchObject({directory: root, stackId: 'ST-local'})
  } finally {
    rmSync(outer, {force: true, recursive: true})
  }
})

test.skipIf(process.platform === 'win32').each(['manifest', 'stack link'])(
  'does not inherit a parent Blueprint or Stack past an out-of-checkout %s',
  (file) => {
    const outer = mkdtempSync(join(tmpdir(), 'cli-checkout-blueprint-outer-'))
    try {
      const root = join(outer, 'repo')
      const studio = join(root, 'studio')
      mkdirSync(join(root, '.git'), {recursive: true})
      mkdirSync(studio)
      writeFileSync(join(root, 'sanity.blueprint.json'), '{"resources":[]}')
      writeStackLink(root, {projectId: 'parent-project', stackId: 'ST-parent'})

      if (file === 'manifest') {
        const outside = join(outer, 'sanity.blueprint.json')
        writeFileSync(outside, '{"resources":[]}')
        symlinkSync(outside, join(studio, 'sanity.blueprint.json'), 'file')
      } else {
        writeStackLink(outer, {projectId: 'outside-project', stackId: 'ST-outside'})
        symlinkSync(join(outer, '.sanity'), join(studio, '.sanity'), 'dir')
      }

      expect(findCheckoutBlueprintFile(studio)).toBeUndefined()
      expect(hasBlueprintConfig(studio)).toBe(false)
      expect(getCheckoutBlueprint(studio)).toBeUndefined()
      expect(inspectCheckoutBlueprint(studio)).toEqual({directory: studio, unlinked: true})
    } finally {
      rmSync(outer, {force: true, recursive: true})
    }
  },
)
