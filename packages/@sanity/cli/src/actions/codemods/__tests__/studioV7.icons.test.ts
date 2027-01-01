import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {getLocalPackageVersion, type Output} from '@sanity/cli-core'
import jscodeshift from 'jscodeshift'
import {beforeEach, describe, expect, test, vi} from 'vitest'

import {migrate} from '../../../../codemods/studioV7.js'
import {type Finding} from '../../../../codemods/studioV7/types.js'
import {installNewPackages} from '../../../util/packageManager/installPackages.js'
import {getPackageManagerChoice} from '../../../util/packageManager/packageManagerChoice.js'
import {studioV7} from '../studioV7.js'
import {type RootIcons, splitRootIcons} from '../studioV7/findings.js'
import {iconPathsByPackage, upgradePackages} from '../studioV7/packages.js'
import {renderReport} from '../studioV7/report.js'

vi.mock('@sanity/cli-core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sanity/cli-core')>()),
  getLocalPackageVersion: vi.fn(async () => null),
}))
vi.mock('../../../util/packageManager/installPackages.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../util/packageManager/installPackages.js')>()),
  installDeclaredPackages: vi.fn(),
  installNewPackages: vi.fn(),
}))
vi.mock('../../../util/packageManager/packageManagerChoice.js', () => ({
  getPackageManagerChoice: vi.fn(),
}))
vi.mock('../../../util/packageManager/getPeerDependencies.js', () => ({
  getPeerDependencies: vi.fn(async () => []),
}))

const output = {error: vi.fn(), log: vi.fn(), warn: vi.fn()} as unknown as Output
const pinned = {sanity: '^7'}

function project(manifest: Record<string, unknown>, files: Record<string, string> = {}): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'studio-v7-icons-'))
  writeFileSync(path.join(dir, 'package.json'), JSON.stringify(manifest))
  for (const [name, content] of Object.entries(files)) writeFileSync(path.join(dir, name), content)
  return dir
}

function run(
  source: string,
  {
    file = '/project/plant.tsx',
    iconPaths = {'/project': true},
  }: {file?: string; iconPaths?: Record<string, boolean>} = {},
) {
  const reportPath = path.join(mkdtempSync(path.join(tmpdir(), 'studio-v7-')), 'report.jsonl')
  const api = {j: jscodeshift, jscodeshift, report: () => {}, stats: () => {}}
  const migrated = migrate({path: file, source}, api, {
    iconPaths: JSON.stringify(iconPaths),
    reportPath,
  })
  const findings: Finding[] = existsSync(reportPath)
    ? readFileSync(reportPath, 'utf8')
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line))
    : []
  return {findings, migrated, reportPath}
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getLocalPackageVersion).mockResolvedValue(null)
  vi.mocked(getPackageManagerChoice).mockResolvedValue({chosen: 'npm'})
})

const upgrade = (workDir: string, required: string[], rootIcons: RootIcons[] = []) =>
  upgradePackages(required, {dry: false, output, pinned, rootIcons, workDir})

const finalize = (workDir: string, reportPath: string, {dry = false} = {}) =>
  studioV7.finalize!({
    dry,
    interactive: false,
    json: true,
    options: {reportPath, scheduledPublishing: 'no'},
    output,
    workDir,
  })

const importsOf = (code: string | undefined) =>
  (code ?? '').split('\n').filter((line) => /^(?:import|export .* from)/.test(line))

const unsupported = (findings: Finding[]) =>
  findings.filter((finding) => finding.type === 'unsupported')

const ADD_ICONS =
  "If the project doesn't declare `@sanity/icons`, add version 5 to its dependencies before you import from a path."

describe('root icon imports in a project whose icons version has a path per icon', () => {
  test('imports an icon from its own path', () => {
    const {findings, migrated} = run(`import {ImageIcon} from '@sanity/icons'
import {defineType} from 'sanity'

export const plant = defineType({icon: ImageIcon, name: 'plant', type: 'document'})
`)

    expect(migrated).toBe(`import {ImageIcon} from '@sanity/icons/Image'
import {defineType} from 'sanity'

export const plant = defineType({icon: ImageIcon, name: 'plant', type: 'document'})
`)
    expect(findings).toEqual([
      {
        file: '/project/plant.tsx',
        from: '@sanity/icons',
        internal: false,
        line: 1,
        name: 'ImageIcon',
        note: 'Moved to `@sanity/icons/Image`.',
        to: '@sanity/icons/Image',
        type: 'moved',
      },
    ])
  })

  test.each([
    ['an alias', `import {ImageIcon as Img} from '@sanity/icons'\nuse(Img)`],
    ['a type-only import', `import type {ImageIcon} from '@sanity/icons'\nuse<typeof ImageIcon>()`],
    ['an inline type', `import {type ImageIcon} from '@sanity/icons'\nuse<typeof ImageIcon>()`],
    ['a re-export', `export {ImageIcon} from '@sanity/icons'`],
    ['a renamed re-export', `export {ImageIcon as Img} from '@sanity/icons'`],
    ['a type-only re-export', `export type {ImageIcon} from '@sanity/icons'`],
    ['a default re-export', `export {ImageIcon as default} from '@sanity/icons'`],
  ])('moves %s to the path of the icon', (_, source) => {
    const {migrated} = run(`${source}\n`)

    expect(migrated).toBe(`${source.replace('@sanity/icons', '@sanity/icons/Image')}\n`)
  })

  test.each(['plant.js', 'plant.jsx', 'plant.mjs', 'plant.ts', 'plant.tsx'])(
    'rewrites %s',
    (name) => {
      const {migrated} = run(`import {ImageIcon} from '@sanity/icons'\nuse(ImageIcon)\n`, {
        file: `/project/${name}`,
      })

      expect(migrated).toBe(`import {ImageIcon} from '@sanity/icons/Image'\nuse(ImageIcon)\n`)
    },
  )

  test('adds to a default import of the icon, unless it only imports the type', () => {
    const {migrated} = run(`import Img from '@sanity/icons/Image'
import type Add from '@sanity/icons/Add'
import {ImageIcon} from '@sanity/icons'
import type {AddIcon} from '@sanity/icons'
use<typeof Add | typeof AddIcon>(Img, ImageIcon)
`)

    expect(importsOf(migrated)).toEqual([
      `import Img, {ImageIcon} from '@sanity/icons/Image'`,
      `import type Add from '@sanity/icons/Add'`,
      `import type {AddIcon} from '@sanity/icons/Add'`,
    ])
  })

  test('makes the other moves in the same file', () => {
    const {findings, migrated} = run(`import {ImageIcon} from '@sanity/icons'
import {StructureBuilder} from 'sanity/desk'
use<StructureBuilder>(ImageIcon)
`)

    expect(importsOf(migrated)).toEqual([
      `import {ImageIcon} from '@sanity/icons/Image'`,
      `import {StructureBuilder} from 'sanity/structure'`,
    ])
    expect(findings).toEqual([
      expect.objectContaining({name: 'ImageIcon', to: '@sanity/icons/Image', type: 'moved'}),
      expect.objectContaining({name: 'StructureBuilder', to: 'sanity/structure', type: 'moved'}),
    ])
  })

  test('leaves the names that are still on the root', () => {
    const {findings, migrated} = run(`import {
  Icon,
  type IconComponent,
  iconImports,
  icons,
  type IconSymbol,
  RocketIcon,
  ThLargeIcon,
} from '@sanity/icons'
use(Icon, iconImports, icons, RocketIcon, ThLargeIcon)
`)

    expect(importsOf(migrated).toSorted()).toEqual(
      [
        `import { RocketIcon } from '@sanity/icons/Rocket'`,
        `import { ThLargeIcon } from '@sanity/icons/ThLarge'`,
        `import { Icon, type IconComponent, iconImports, icons, type IconSymbol } from '@sanity/icons'`,
      ].toSorted(),
    )
    expect(findings.map((finding) => 'name' in finding && finding.name)).toEqual([
      'RocketIcon',
      'ThLargeIcon',
    ])
  })

  test('has nothing to do when the root import only has names that stay', () => {
    expect(
      run(`import {Icon, icons} from '@sanity/icons'
export {iconImports} from '@sanity/icons'
export type {IconSymbol} from '@sanity/icons'
use(Icon, icons)
`),
    ).toMatchObject({findings: [], migrated: undefined})
  })

  test('leaves icons of the same name from somewhere else', () => {
    expect(
      run(
        `import {ImageIcon} from './icons'\nimport {icons} from '@sanity/icons'\nuse(ImageIcon, icons)\n`,
      ),
    ).toMatchObject({findings: [], migrated: undefined})
  })

  test('rewrites the icons a namespace import reads, and keeps it for the rest', () => {
    const {findings, migrated} = run(`import * as Icons from '@sanity/icons'
use(Icons.ImageIcon, <Icons.RocketIcon />, Icons.icons)
`)

    expect(importsOf(migrated).toSorted()).toEqual(
      [
        `import * as Icons from '@sanity/icons'`,
        `import { ImageIcon } from '@sanity/icons/Image'`,
        `import { RocketIcon } from '@sanity/icons/Rocket'`,
      ].toSorted(),
    )
    expect(migrated).toContain('use(ImageIcon, <RocketIcon />, Icons.icons)')
    expect(unsupported(findings)).toEqual([])
  })

  test.each([
    ['namespace', `import * as Icons from '@sanity/icons'\nuse(Icons[name])\n`],
    ['export-all', `export * from '@sanity/icons'\n`],
    ['require', `const icons = require('@sanity/icons')\n`],
    ['dynamic-import', `const load = () => import('@sanity/icons')\n`],
    ['module-path', `vi.mock('@sanity/icons', () => ({ImageIcon: () => null}))\n`],
  ])('reports a %s it cannot rewrite, with what changed', (reason, source) => {
    const {findings, migrated} = run(source)

    expect(migrated).toBeUndefined()
    expect(findings).toEqual([
      expect.objectContaining({
        from: '@sanity/icons',
        name: '*',
        note: `Since version 5, each icon has its own path, such as \`@sanity/icons/Image\`, and the root has none. ${ADD_ICONS}`,
        reason,
        type: 'unsupported',
      }),
    ])
    expect(renderReport(findings, '/project')).toContain(ADD_ICONS)
  })

  test('reports the path of an icon that is destructured from the root', () => {
    const {findings} = run(`const {ImageIcon, icons} = require('@sanity/icons')\n`)

    expect(findings).toEqual([
      expect.objectContaining({
        name: 'ImageIcon',
        note: `Moved to \`@sanity/icons/Image\`. ${ADD_ICONS}`,
        type: 'unsupported',
      }),
    ])
  })

  test('changes nothing the second time', () => {
    const {migrated} = run(`import {icons, ImageIcon} from '@sanity/icons'
import * as Icons from '@sanity/icons'
export {RocketIcon} from '@sanity/icons'
use(icons, ImageIcon, Icons.AddIcon)
`)

    const second = run(migrated!)

    expect(second.migrated).toBeUndefined()
    // Not a change: it only has `finalize` make sure the project has the package
    expect(second.findings).toEqual([
      {file: '/project/plant.tsx', package: '/project', type: 'icon-paths'},
    ])
  })

  test.each([
    ['an import', `import {ImageIcon} from '@sanity/icons/Image'\nuse(ImageIcon)\n`],
    ['a re-export', `export {ImageIcon} from '@sanity/icons/Image'\n`],
    ['a dynamic import', `const load = () => import('@sanity/icons/Image')\n`],
  ])('notes %s that already uses an icon path, and leaves it', (_, source) => {
    const {findings, migrated} = run(source)

    expect(migrated).toBeUndefined()
    expect(findings).toEqual([
      {file: '/project/plant.tsx', package: '/project', type: 'icon-paths'},
    ])
  })

  test('does not count an icon path in a comment', () => {
    expect(run(`// import {ImageIcon} from '@sanity/icons/Image'\n`).findings).toEqual([])
  })
})

describe('root icon imports in a project whose icons version only has them on the root', () => {
  test.each([
    ['an import', `import {ImageIcon} from '@sanity/icons'\nuse(ImageIcon)\n`],
    ['a re-export', `export {ImageIcon} from '@sanity/icons'\n`],
    ['a namespace import', `import * as Icons from '@sanity/icons'\nuse(Icons.ImageIcon)\n`],
    ['a namespace read by name', `import * as Icons from '@sanity/icons'\nuse(Icons[name])\n`],
    ['an export-all', `export * from '@sanity/icons'\n`],
  ])('leaves %s and lists the file', (_, source) => {
    const {findings, migrated} = run(source, {iconPaths: {'/project': false}})

    expect(migrated).toBeUndefined()
    expect(findings).toEqual([
      {file: '/project/plant.tsx', package: '/project', type: 'root-icons'},
    ])
  })

  test.each([
    ['/project/packages/plugin/index.ts', false],
    ['/project/packages/plugin-two/index.ts', true],
    ['/project/index.ts', true],
  ])('goes by the closest package that declares the icons, for %s', (file, moves) => {
    const {migrated} = run(`export {ImageIcon} from '@sanity/icons'\n`, {
      file,
      iconPaths: {'/project': true, '/project/packages/plugin': false},
    })

    expect(migrated !== undefined).toBe(moves)
  })

  test('does not list a file version 5 does not break', () => {
    const {findings} = run(`import {icons} from '@sanity/icons'\nuse(icons)\n`, {
      iconPaths: {'/project': false},
    })

    expect(findings).toEqual([])
  })

  test('still makes the other changes in the file', () => {
    const {findings, migrated} = run(
      `import {ImageIcon} from '@sanity/icons'
import {StructureBuilder} from 'sanity/desk'
use<StructureBuilder>(ImageIcon)
`,
      {iconPaths: {'/project': false}},
    )

    expect(migrated).toContain(`import {ImageIcon} from '@sanity/icons'\n`)
    expect(findings).toContainEqual({
      file: '/project/plant.tsx',
      package: '/project',
      type: 'root-icons',
    })
  })
})

describe('whether the icons version has a path per icon', () => {
  test.each([
    ['is not declared, so the codemod adds one that has', {}, '3.8.0', true],
    ['is declared below 4.1.0', {dependencies: {'@sanity/icons': '^3.8.0'}}, '3.8.0', false],
    ['is declared in dev below 4.1.0', {devDependencies: {'@sanity/icons': '^3'}}, '3.8.0', false],
    ['is declared at 4.1.0', {dependencies: {'@sanity/icons': '^4.1.0'}}, null, true],
    ['is declared at 5', {dependencies: {'@sanity/icons': '^5.4.1'}}, '5.4.1', true],
    [
      'is installed at 4.1.0 from a lower range',
      {dependencies: {'@sanity/icons': '^4.0.0'}},
      '4.1.0',
      true,
    ],
    ['is installed at 4.0.0', {dependencies: {'@sanity/icons': '^4.0.0'}}, '4.0.0', false],
    [
      'is declared lower than another copy',
      {dependencies: {'@sanity/icons': '^3.8.0'}},
      '5.4.1',
      false,
    ],
    [
      'comes from a tag that installed 5',
      {dependencies: {'@sanity/icons': 'latest'}},
      '5.4.1',
      true,
    ],
    [
      'comes from a tag and is not installed',
      {dependencies: {'@sanity/icons': 'latest'}},
      null,
      false,
    ],
    [
      'is a peer that can be below 4.1.0',
      {
        devDependencies: {'@sanity/icons': '^5.4.1'},
        peerDependencies: {'@sanity/icons': '^3 || ^5'},
      },
      '5.4.1',
      false,
    ],
    ['is a peer at 5', {peerDependencies: {'@sanity/icons': '^5.0.0'}}, '5.4.1', true],
  ])('when it %s', async (_, manifest, installed, expected) => {
    vi.mocked(getLocalPackageVersion).mockResolvedValue(installed)

    const workDir = project(manifest)

    await expect(iconPathsByPackage(workDir)).resolves.toEqual({[workDir]: expected})
  })

  test('reads the range a catalog sets', async () => {
    const workDir = project(
      {dependencies: {'@sanity/icons': 'catalog:'}},
      {'pnpm-workspace.yaml': `packages:\n  - '.'\ncatalog:\n  '@sanity/icons': ^5.4.1\n`},
    )

    await expect(iconPathsByPackage(workDir)).resolves.toEqual({[workDir]: true})
  })

  test.each([
    ['peerDependencies', 'catalog:', '^3 || ^5', '5.4.1', false],
    ['peerDependencies', 'catalog:plugin', '^3 || ^5', '5.4.1', false],
    ['optionalDependencies', 'catalog:', '^5.4.1', null, true],
    ['optionalDependencies', 'catalog:plugin', '^5.4.1', null, true],
  ])(
    'is the same for %s from %s as for the range written out',
    async (section, specifier, range, installed, expected) => {
      vi.mocked(getLocalPackageVersion).mockResolvedValue(installed)
      const icons = {'@sanity/icons': range}
      const catalogs: Record<string, object> = {
        'catalog:': {catalog: icons},
        'catalog:plugin': {catalogs: {plugin: icons}},
      }
      const writtenOut = project({[section]: icons})
      const fromCatalog = project(
        {[section]: {'@sanity/icons': specifier}},
        {'pnpm-workspace.yaml': JSON.stringify({packages: ['.'], ...catalogs[specifier]})},
      )

      await expect(iconPathsByPackage(writtenOut)).resolves.toEqual({[writtenOut]: expected})
      await expect(iconPathsByPackage(fromCatalog)).resolves.toEqual({[fromCatalog]: expected})
    },
  )

  test('is a question for each package inside the studio that declares it', async () => {
    const workDir = project({dependencies: {sanity: '^6.3.0'}})
    const nested = (name: string, manifest: string) => {
      const dir = path.join(workDir, 'packages', name)
      mkdirSync(dir, {recursive: true})
      writeFileSync(path.join(dir, 'package.json'), manifest)
      return dir
    }
    const older = nested('older', JSON.stringify({dependencies: {'@sanity/icons': '^3.8.0'}}))
    const newer = nested('newer', JSON.stringify({dependencies: {'@sanity/icons': '^5.4.1'}}))
    nested('undeclared', '{}')
    nested('unreadable', '{')
    nested('node_modules/installed', JSON.stringify({dependencies: {'@sanity/icons': '^3.8.0'}}))

    await expect(iconPathsByPackage(workDir)).resolves.toEqual({
      [newer]: true,
      [older]: false,
      [workDir]: true,
    })
  })

  test.each([
    ['a dot folder', '.preview', (dir: string) => mkdirSync(dir)],
    ['a symlinked folder', 'shared', (dir: string) => symlinkSync(project({}), dir, 'junction')],
  ])('is a question for a package in %s too', async (_, name, create) => {
    const workDir = project({dependencies: {sanity: '^6.3.0'}})
    const dir = path.join(workDir, name)
    create(dir)
    writeFileSync(
      path.join(dir, 'package.json'),
      JSON.stringify({dependencies: {'@sanity/icons': '3.8.0'}}),
    )

    await expect(iconPathsByPackage(workDir)).resolves.toEqual({[dir]: false, [workDir]: true})
  })
})

const installPackage = (
  dir: string,
  name: string,
  version: string,
  dependencies = {},
  manifest = {},
) => {
  const installed = path.join(dir, 'node_modules', name)
  mkdirSync(installed, {recursive: true})
  writeFileSync(
    path.join(installed, 'package.json'),
    JSON.stringify({dependencies, name, version, ...manifest}),
  )
}
const projectWithWeb = (
  manifest: Record<string, unknown>,
  dependencies: Record<string, string> = {},
) => {
  const workDir = realpathSync(project({dependencies: {sanity: '^6.3.0', ...dependencies}}))
  const dir = path.join(workDir, 'web')
  mkdirSync(dir)
  writeFileSync(path.join(dir, 'package.json'), JSON.stringify(manifest))
  return {dir, workDir}
}

describe('a package inside the studio whose dependencies bring older icons', () => {
  beforeEach(async () => {
    const actual = await vi.importActual<typeof import('@sanity/cli-core')>('@sanity/cli-core')
    vi.mocked(getLocalPackageVersion).mockImplementation(actual.getLocalPackageVersion)
  })

  test.each([
    ['3.8.0', false],
    ['5.4.1', true],
  ])('goes by its own copy, at %s', async (version, expected) => {
    const {dir, workDir} = projectWithWeb({dependencies: {'@sanity/ui': '2.16.2'}})
    installPackage(workDir, '@sanity/icons', '3.8.0')
    installPackage(dir, '@sanity/icons', version)

    await expect(iconPathsByPackage(workDir)).resolves.toEqual({
      [dir]: expected,
      [workDir]: true,
    })
  })

  test.each([
    ['needs them', {'@sanity/ui': '2.16.2'}],
    ['came with another one', {'@example/fields': '1.0.0'}],
  ])('keeps its root imports when a dependency installed inside it %s', async (_, dependencies) => {
    const {dir, workDir} = projectWithWeb({dependencies})
    installPackage(workDir, '@sanity/icons', '3.8.0')
    installPackage(dir, '@sanity/ui', '2.16.2', {'@sanity/icons': '^3.7.0'})

    await expect(iconPathsByPackage(workDir)).resolves.toEqual({[dir]: false, [workDir]: true})
  })

  test.each(['optionalDependencies', 'peerDependencies'])(
    'keeps its root imports when a dependency installed inside it needs them in its %s',
    async (section) => {
      const {dir, workDir} = projectWithWeb({dependencies: {'@example/fields': '1.0.0'}})
      const older = {[section]: {'@sanity/icons': '^3.8.0'}}
      installPackage(workDir, '@sanity/icons', '3.8.0')
      installPackage(dir, '@example/fields', '1.0.0', {}, older)

      await expect(iconPathsByPackage(workDir)).resolves.toEqual({[dir]: false, [workDir]: true})
    },
  )

  test.each([
    ['the studio declares too', {'@sanity/ui': '^2.16.2'}, {'@sanity/ui': '^2.16.2'}],
    ['only the package declares', {}, {'@sanity/vision': '6.3.0'}],
    ['both pin the same version', {'@sanity/vision': '6.3.0'}, {'@sanity/vision': '6.3.0'}],
    ['is the studio itself', {}, {sanity: '^6.3.0'}],
  ])(
    'moves its imports when the dependency that needs them is next to the studio and %s',
    async (_, studio, dependencies) => {
      const {workDir} = projectWithWeb({dependencies}, studio)
      const older = {'@sanity/icons': '^3.7.0'}
      installPackage(workDir, '@sanity/icons', '3.8.0')
      installPackage(workDir, '@sanity/ui', '2.16.2', older)
      installPackage(workDir, '@sanity/vision', '6.3.0', older)
      installPackage(workDir, 'sanity', '6.3.0', older)

      await expect(iconPathsByPackage(workDir)).resolves.toEqual({[workDir]: true})
    },
  )

  test('moves its imports when the dependency that needs older icons is only linked into it', async () => {
    const {dir, workDir} = projectWithWeb({dependencies: {'@sanity/ui': '2.16.2'}})
    const store = path.join(workDir, 'node_modules/.pnpm/@sanity+ui@2.16.2')
    installPackage(workDir, '@sanity/icons', '3.8.0')
    installPackage(store, '@sanity/ui', '2.16.2', {'@sanity/icons': '^3.7.0'})
    mkdirSync(path.join(dir, 'node_modules/@sanity'), {recursive: true})
    symlinkSync(
      path.join(store, 'node_modules/@sanity/ui'),
      path.join(dir, 'node_modules/@sanity/ui'),
      'junction',
    )

    await expect(iconPathsByPackage(workDir)).resolves.toEqual({[workDir]: true})
  })

  test.each([
    ['has no dependencies', {}],
    ['only has the studio as a peer', {peerDependencies: {sanity: '^6 || ^7'}}],
    ['has a dependency that takes the new icons', {dependencies: {'@sanity/ui': '^4.4.16'}}],
    ['has a dependency without icons', {dependencies: {react: '^19.0.0'}}],
    ['has a dependency that is not installed', {dependencies: {missing: '^1.0.0'}}],
  ])('uses the copy of the studio when it %s', async (_, manifest) => {
    const {workDir} = projectWithWeb(manifest)
    installPackage(workDir, '@sanity/icons', '3.8.0')
    installPackage(workDir, 'sanity', '6.3.0', {'@sanity/icons': '^3.7.4'})
    installPackage(workDir, '@sanity/ui', '4.4.17', {'@sanity/icons': '^5.4.1'})
    installPackage(workDir, 'react', '19.0.0')

    await expect(iconPathsByPackage(workDir)).resolves.toEqual({[workDir]: true})
  })

  test('is told to declare the icons before running the codemod again', async () => {
    const {dir, workDir} = projectWithWeb({dependencies: {'@sanity/ui': '2.16.2'}})
    installPackage(dir, '@sanity/icons', '3.8.0')

    await expect(
      upgrade(workDir, [], [{files: ['web/index.ts'], package: 'web'}]),
    ).resolves.toEqual([
      "Kept the `@sanity/icons` that web uses. Version 5 has no icons at its root, which breaks the imports in web/index.ts. Each icon has its own path, such as `@sanity/icons/Image`, only since version 4.1.0, and web/package.json doesn't declare it, which leaves web on an older version. To move the imports, first add `@sanity/icons@^5.4.1` to web/package.json and install it, then run this codemod again.",
    ])
  })

  test('keeps its root imports while the older copy is installed, whatever it declares', async () => {
    const {dir, workDir} = projectWithWeb({
      dependencies: {'@sanity/icons': '^5.4.1', '@sanity/ui': '2.16.2'},
    })
    installPackage(dir, '@sanity/icons', '3.8.0')

    await expect(iconPathsByPackage(workDir)).resolves.toEqual({[dir]: false, [workDir]: true})
    await expect(
      upgrade(workDir, [], [{files: ['web/index.ts'], package: 'web'}]),
    ).resolves.toEqual([
      expect.stringContaining(
        "only since version 4.1.0, and web still has 3.8.0 installed, which web/package.json doesn't allow. To move the imports, first install a version it allows (npm can keep the older one until you delete `node_modules` and `package-lock.json`), then run this codemod again.",
      ),
    ])
  })
})

describe('the @sanity/icons package', () => {
  test('is added in the range v7 needs when the migrated code imports from it', async () => {
    const workDir = project({dependencies: {sanity: '^6.3.0'}})

    await expect(upgrade(workDir, ['@sanity/icons'])).resolves.toEqual([])
    expect(installNewPackages).toHaveBeenCalledWith(
      {dev: false, packageManager: 'npm', packages: ['sanity@^7', '@sanity/icons@^5.4.1']},
      {output, workDir},
    )
  })

  test.each(['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'])(
    'is not added when %s has it',
    async (section) => {
      vi.mocked(getLocalPackageVersion).mockResolvedValue('5.4.1')
      const workDir = project({[section]: {'@sanity/icons': '^5.4.1'}})

      await expect(upgrade(workDir, ['@sanity/icons'])).resolves.toEqual([])
      expect(installNewPackages).not.toHaveBeenCalled()
    },
  )

  test('says which files its next major breaks when the project stays below it', async () => {
    vi.mocked(getLocalPackageVersion).mockResolvedValue('3.8.0')
    const workDir = project({dependencies: {'@sanity/icons': '^3.8.0'}})

    await expect(
      upgrade(workDir, [], [{files: ['schemaTypes/fern.ts', 'schemaTypes/plant.ts'], package: ''}]),
    ).resolves.toEqual([
      "Kept `@sanity/icons` at the version this project uses (3.8.0). Studio v7 needs `@sanity/icons@^5.4.1`. Consider upgrading the project's direct dependency to 5.4.1, the lowest version in that range, to avoid installing another copy. Version 5 has no icons at its root, which breaks the imports in schemaTypes/fern.ts, schemaTypes/plant.ts. Each icon has its own path, such as `@sanity/icons/Image`, only since version 4.1.0, and package.json allows older versions: `^3.8.0` in dependencies. To move the imports, first raise that range to start at 4.1.0 or later and install, then run this codemod again.",
    ])
  })

  test('says to raise a peer range that keeps the imports on the root with version 5 installed', async () => {
    vi.mocked(getLocalPackageVersion).mockResolvedValue('5.4.1')
    const devDependencies = {'@sanity/icons': '^5.4.1'}
    const kept = project({devDependencies, peerDependencies: {'@sanity/icons': '^3 || ^5'}})
    const raised = project({devDependencies, peerDependencies: {'@sanity/icons': '^4.1.0 || ^5'}})

    await expect(iconPathsByPackage(kept)).resolves.toEqual({[kept]: false})
    await expect(upgrade(kept, [], [{files: ['plant.ts'], package: ''}])).resolves.toEqual([
      expect.stringContaining('allows older versions: `^3 || ^5` in peerDependencies.'),
    ])
    await expect(iconPathsByPackage(raised)).resolves.toEqual({[raised]: true})
  })

  test('lists each range to raise, with the catalog it comes from', async () => {
    vi.mocked(getLocalPackageVersion).mockResolvedValue('3.8.0')
    const workDir = project({
      devDependencies: {'@sanity/icons': 'catalog:'},
      optionalDependencies: {'@sanity/icons': '^5.4.1'},
      peerDependencies: {'@sanity/icons': 'catalog:plugin'},
    })
    writeFileSync(
      path.join(workDir, 'pnpm-workspace.yaml'),
      `catalog:
  '@sanity/icons': ^3.8.0
catalogs:
  plugin:
    '@sanity/icons': ^3 || ^5
`,
    )

    const [note] = await upgrade(workDir, [], [{files: ['plant.ts'], package: ''}])

    expect(note).toContain(
      'package.json allows older versions: `^3.8.0` in devDependencies (from the `default` catalog), `^3 || ^5` in peerDependencies (from the `plugin` catalog). To move the imports, first raise each of those ranges to start at 4.1.0 or later and install, then run this codemod again.',
    )
  })

  test('says so when only a peer range declares it', async () => {
    const workDir = project({peerDependencies: {'@sanity/icons': '^3.8.0'}})

    await expect(upgrade(workDir, [], [{files: ['plant.ts'], package: ''}])).resolves.toEqual([
      'Kept the `@sanity/icons` this project uses. Version 5 has no icons at its root, which breaks the imports in plant.ts. Each icon has its own path, such as `@sanity/icons/Image`, only since version 4.1.0, and package.json allows older versions: `^3.8.0` in peerDependencies. To move the imports, first raise that range to start at 4.1.0 or later and install, then run this codemod again.',
    ])
  })
})

describe('a run that finds icon paths already in the source', () => {
  const source = `export {ImageIcon} from '@sanity/icons/Image'\n`

  test('adds the package when an earlier run stopped before installing it', async () => {
    const workDir = project({dependencies: {sanity: '^6.3.0'}})
    const paths = {file: path.join(workDir, 'plant.ts'), iconPaths: {[workDir]: true}}
    const first = run(`export {ImageIcon} from '@sanity/icons'\n`, paths)
    const second = run(first.migrated!, paths)

    const finalized = await finalize(workDir, second.reportPath)

    expect(first.migrated).toBe(source)
    expect(second.migrated).toBeUndefined()
    expect(installNewPackages).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        dev: false,
        packages: [expect.stringMatching(/^sanity@/), '@sanity/icons@^5.4.1'],
      }),
      {output, workDir},
    )
    expect(finalized).toMatchObject({result: {findings: []}})
    expect(finalized).not.toHaveProperty('result.packages')
  })

  test('does not add it for a nested package that has its own', async () => {
    const workDir = project({dependencies: {sanity: '^6.3.0'}})
    const nested = path.join(workDir, 'packages', 'plugin')
    const {reportPath} = run(source, {
      file: path.join(nested, 'icons.ts'),
      iconPaths: {[nested]: true, [workDir]: true},
    })

    await finalize(workDir, reportPath)

    expect(installNewPackages).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({packages: [expect.stringMatching(/^sanity@/)]}),
      {output, workDir},
    )
  })

  test('installs and reports nothing when the project is already up to date', async () => {
    vi.mocked(getLocalPackageVersion).mockResolvedValue('5.4.1')
    const workDir = project({dependencies: {'@sanity/icons': '^5.4.1', sanity: '^7.1.0'}})
    const {reportPath} = run(source, {
      file: path.join(workDir, 'plant.ts'),
      iconPaths: {[workDir]: true},
    })

    const finalized = await finalize(workDir, reportPath)

    expect(installNewPackages).not.toHaveBeenCalled()
    expect(finalized).toMatchObject({result: {findings: []}})
    expect(finalized).not.toHaveProperty('result.packages')
    expect(existsSync(path.join(workDir, 'sanity-v7-migration.json'))).toBe(false)
  })
})

describe('the files that read root icons', () => {
  test('are listed for the package that declares the version they use', async () => {
    vi.mocked(getLocalPackageVersion).mockResolvedValue('3.8.0')
    const workDir = project({dependencies: {'@sanity/icons': '^3.8.0'}})
    const older = path.join(workDir, 'packages', 'older')
    mkdirSync(older, {recursive: true})
    writeFileSync(
      path.join(older, 'package.json'),
      JSON.stringify({dependencies: {'@sanity/icons': '^3.8.0'}}),
    )
    const rootIcon = (dir: string, name: string): Finding => ({
      file: path.join(dir, name),
      package: dir,
      type: 'root-icons',
    })

    const {rootIcons} = splitRootIcons(
      [rootIcon(older, 'b.ts'), rootIcon(workDir, 'plant.ts'), rootIcon(older, 'a.ts')],
      workDir,
    )

    await expect(upgrade(workDir, [], rootIcons)).resolves.toEqual([
      expect.stringContaining('breaks the imports in plant.ts.'),
      'Kept the `@sanity/icons` that packages/older uses. Version 5 has no icons at its root, which breaks the imports in packages/older/a.ts, packages/older/b.ts. Each icon has its own path, such as `@sanity/icons/Image`, only since version 4.1.0, and packages/older/package.json allows older versions: `^3.8.0` in dependencies. To move the imports, first raise that range to start at 4.1.0 or later and install, then run this codemod again.',
    ])
  })

  test('are left alone and listed for a package in a dot folder', async () => {
    const workDir = project({dependencies: {sanity: '^6.3.0'}})
    const preview = path.join(workDir, '.preview')
    mkdirSync(preview)
    writeFileSync(
      path.join(preview, 'package.json'),
      JSON.stringify({dependencies: {'@sanity/icons': '^3.8.0'}}),
    )

    const {findings, migrated} = run(`export {ImageIcon} from '@sanity/icons'\n`, {
      file: path.join(preview, 'icons.ts'),
      iconPaths: await iconPathsByPackage(workDir),
    })

    expect(migrated).toBeUndefined()
    await expect(
      upgrade(workDir, [], splitRootIcons(findings, workDir).rootIcons),
    ).resolves.toEqual([
      expect.stringMatching(
        /^Kept the `@sanity\/icons` that \.preview uses\..* breaks the imports in \.preview\/icons\.ts\./,
      ),
    ])
  })

  test('are listed in the package note, not among the findings', async () => {
    vi.mocked(getLocalPackageVersion).mockResolvedValue('3.8.0')
    const workDir = project({dependencies: {'@sanity/icons': '^3.8.0'}})
    const {reportPath} = run(`export {ImageIcon} from '@sanity/icons'\n`, {
      file: path.join(workDir, 'plant.ts'),
      iconPaths: {[workDir]: false},
    })

    const finalized = await finalize(workDir, reportPath, {dry: true})

    expect(finalized).toMatchObject({
      result: {
        findings: [],
        packages: [expect.stringContaining('breaks the imports in plant.ts.')],
      },
    })
  })
})
