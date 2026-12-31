import {readFile} from 'node:fs/promises'
import path from 'node:path'

import {validRange} from 'semver'
import {parseDocument} from 'yaml'

import {detectWorkspace} from '../../../util/packageManager/installationInfo/detectWorkspace.js'
import {getInstallCommand} from '../../../util/packageManager/installPackages.js'
import {
  getPackageManagerChoice,
  type PackageManager,
} from '../../../util/packageManager/packageManagerChoice.js'
import {catalogName, type Catalogs, readCatalogs, resolveCatalog} from './catalog.js'
import {projectPath} from './findings.js'
import {admits, meets, pinnedVersions, STUDIO_DEPENDENCIES} from './packages.js'

type Ranges = Readonly<Record<string, string>>

/** A package an override's key names, with the range it's limited to, if any. */
interface Target {
  name: string

  range?: string
}

interface Override {
  /** The packages the override is limited to the dependencies of. */
  parents: Target[]
  /** The key as written, with the keys around it when it's nested. */
  selector: string
  target: Target
  value: string
}

/** Whether an override's value is a range set elsewhere: `$name` or `catalog:`. */
const isReference = (value: string) => value.startsWith('$') || value.startsWith('catalog:')

/** Turns the contents of an override field into its overrides. */
type ReadOverrides = (field: unknown) => Override[]

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

/** `sanity@npm:^7` as its name and range. */
function parseTarget(text: string): Target {
  const at = text.indexOf('@', 1)
  if (at === -1) return {name: text}
  return {name: text.slice(0, at), range: text.slice(at + 1).replace(/^npm:/, '')}
}

/** Overrides in a flat object, whose keys `split` takes apart into parents and the package. */
function readFlat(field: unknown, split: (key: string) => string[]): Override[] {
  if (!isRecord(field)) return []
  return Object.entries(field).flatMap(([selector, value]) => {
    const targets = split(selector).map((part) => parseTarget(part))
    const target = targets.pop()
    return target && typeof value === 'string' ? [{parents: targets, selector, target, value}] : []
  })
}

/** pnpm: `parent>name`, where a `>` after a space, `|` or `@` belongs to a range instead. */
const readPnpm: ReadOverrides = (field) => readFlat(field, (key) => key.split(/(?<=[^ |@])>/))

/** The parts of a Yarn key, with a scope kept in one part with its name. */
const yarnParts = (key: string) => key.match(/(?:@[^/@]+\/)?[^/]+/g) ?? []

const isGlob = (part: string) => /^\*+$/.test(part)

/** Yarn: `parent/name`, and in Yarn 1 also globs such as `**\/name`. */
const readYarn: ReadOverrides = (field) =>
  readFlat(field, (key) => yarnParts(key).filter((part) => !isGlob(part)))

/** Yarn 2 and later, which match a glob key against nothing. */
const readYarnBerry: ReadOverrides = (field) =>
  readYarn(field).filter(({selector}) => !yarnParts(selector).some((part) => isGlob(part)))

/** npm: an object nests the overrides of a package's dependencies, and `.` is the package itself. */
function readNested(field: unknown, parents: string[] = []): Override[] {
  if (!isRecord(field)) return []
  return Object.entries(field).flatMap(([key, value]) => {
    const keys = key === '.' ? parents : [...parents, key]
    if (isRecord(value)) return readNested(value, keys)
    const targets = keys.map((part) => parseTarget(part))
    const target = targets.pop()
    if (!target || typeof value !== 'string') return []
    return [{parents: targets, selector: keys.join(' > '), target, value}]
  })
}

const readNpm: ReadOverrides = (field) => readNested(field)

async function readYaml(file: string): Promise<Record<string, unknown> | undefined> {
  const contents: unknown = await readFile(file, 'utf8')
    .then((text) => parseDocument(text).toJS())
    .catch(() => null)
  return isRecord(contents) ? contents : undefined
}

async function readJson(file: string): Promise<Record<string, unknown>> {
  const contents: unknown = await readFile(file, 'utf8')
    .then((text) => JSON.parse(text))
    .catch(() => null)
  return isRecord(contents) ? contents : {}
}

interface OverrideField {
  field: string
  file: string
  overrides: Override[]
}

/** The overrides `manager` reads, all from the workspace root. */
async function readOverrideFields(
  root: string,
  manager: PackageManager,
  manifest: Record<string, unknown>,
  yarnBerry: boolean,
): Promise<OverrideField[]> {
  const file = path.join(root, 'package.json')
  switch (manager) {
    case 'bun': {
      return [
        {field: 'overrides', file, overrides: readNpm(manifest.overrides)},
        {field: 'resolutions', file, overrides: readYarn(manifest.resolutions)},
      ]
    }
    case 'npm': {
      return [{field: 'overrides', file, overrides: readNpm(manifest.overrides)}]
    }
    case 'pnpm': {
      const workspaceFile = path.join(root, 'pnpm-workspace.yaml')
      const [workspace, lockfile] = await Promise.all([
        readYaml(workspaceFile),
        readYaml(path.join(root, 'pnpm-lock.yaml')),
      ])
      // pnpm 11 stopped reading overrides from package.json. The lockfile lists the ones in use,
      // which tells the versions apart.
      const applied = lockfile && (isRecord(lockfile.overrides) ? lockfile.overrides : {})
      const inUse = (overrides: Override[]) =>
        overrides.filter(({selector, value}) => {
          if (!applied) return true
          // The lockfile has the range that a reference stands for, not the reference
          if (isReference(value)) return Object.hasOwn(applied, selector)
          return applied[selector] === value
        })
      const settings = isRecord(manifest.pnpm) ? manifest.pnpm : {}
      return [
        {field: 'overrides', file: workspaceFile, overrides: readPnpm(workspace?.overrides)},
        {field: 'pnpm.overrides', file, overrides: inUse(readPnpm(settings.overrides))},
        {field: 'resolutions', file, overrides: inUse(readPnpm(manifest.resolutions))},
      ]
    }
    case 'yarn': {
      const read = yarnBerry ? readYarnBerry : readYarn
      return [{field: 'resolutions', file, overrides: read(manifest.resolutions)}]
    }
    default: {
      return []
    }
  }
}

function declaredIn(manifest: Record<string, unknown>, name: string): string | undefined {
  for (const section of [manifest.dependencies, manifest.devDependencies]) {
    const specifier = isRecord(section) ? section[name] : undefined
    if (typeof specifier === 'string') return specifier
  }
  return undefined
}

/**
 * The range an override's value stands for once the codemod has upgraded the project, or
 * `undefined` when it isn't a version range, such as a local path, a tag or another package.
 */
function resolveValue(
  {target, value}: Override,
  {
    catalogs,
    manifest,
    pinned,
    studioManifest,
  }: {
    catalogs: Catalogs | undefined
    /** The root `package.json`, which `$name` refers to. */
    manifest: Record<string, unknown>
    pinned: Ranges
    studioManifest: Record<string, unknown>
  },
): string | undefined {
  let name = target.name
  let specifier: string | undefined = value
  if (value.startsWith('$')) {
    name = value.slice(1)
    specifier = declaredIn(manifest, name)
    if (specifier === undefined) return undefined
    // The codemod upgrades the studio's own dependencies, and nothing else in the workspace
    if (manifest === studioManifest && pinned[name] && validRange(specifier)) return pinned[name]
  }
  const catalog = catalogName(specifier)
  if (catalog !== undefined) {
    const upgraded = catalogName(declaredIn(studioManifest, name) ?? '') === catalog
    specifier = (upgraded && pinned[name]) || resolveCatalog(specifier, name, catalogs)
  }
  if (specifier?.startsWith('npm:')) {
    const alias = specifier.slice('npm:'.length)
    if (validRange(alias)) return alias
    const {name: aliased, range} = parseTarget(alias)
    specifier = aliased === target.name ? range : undefined
  }
  return specifier !== undefined && validRange(specifier) ? specifier : undefined
}

/**
 * Notes on the package manager overrides that hold a package at a version Studio v7 doesn't
 * support, or that npm can't upgrade a package with. The package manager applies them whatever the
 * project's own ranges say, so the upgrade can succeed and still leave the old version installed.
 *
 * `pinned` are the packages the codemod upgrades, and `kept` the ones it leaves for the user.
 */
export async function overrideNotes(
  workDir: string,
  {kept = STUDIO_DEPENDENCIES, pinned = pinnedVersions()}: {kept?: Ranges; pinned?: Ranges} = {},
): Promise<string[]> {
  const {chosen, mostOptimal} = await getPackageManagerChoice(workDir, {interactive: false})
  // What the project uses, even when it isn't installed here and the codemod falls back to another
  const manager = mostOptimal ?? chosen
  const {root, yarnBerry} = await detectWorkspace(workDir)
  const manifest = await readJson(path.join(root, 'package.json'))
  const fields = await readOverrideFields(root, manager, manifest, yarnBerry)
  if (fields.every(({overrides}) => overrides.length === 0)) return []

  const studioManifest =
    path.resolve(workDir) === root ? manifest : await readJson(path.join(workDir, 'package.json'))
  const catalogs = (await readCatalogs(workDir).catch(() => null)) ?? undefined
  const needs: Ranges = {...kept, ...pinned}
  const inStudio = ({name, range}: Target) =>
    needs[name] !== undefined && (range === undefined || admits(range, needs[name]))

  const install = getInstallCommand(manager)
  // npm also fails when an override of a direct dependency doesn't repeat its range exactly
  const fix = (needed: string) =>
    manager === 'npm'
      ? `Remove the override, then run \`${install}\` and the codemod again.`
      : `Remove the override or change it to \`${needed}\`, then run \`${install}\`.`

  // npm fails with EOVERRIDE when it upgrades a direct dependency of the root project that has an
  // override, whatever its range. One set to `$name` follows the dependency, so npm accepts that.
  const blocksUpgrade = ({parents, target, value}: Override) => {
    if (manager !== 'npm' || manifest !== studioManifest) return false
    if (parents.length > 0 || value.startsWith('$')) return false
    const declared = declaredIn(manifest, target.name)
    const upgradedTo = pinned[target.name]
    return declared !== undefined && upgradedTo !== undefined && !meets(declared, upgradedTo)
  }

  return fields.flatMap(({field, file, overrides}) =>
    overrides.flatMap((override) => {
      const {parents, selector, target, value} = override
      if (![...parents, target].every((part) => inStudio(part))) return []
      const range = resolveValue(override, {catalogs, manifest, pinned, studioManifest})
      const needed = needs[target.name]
      if (range === undefined) return []
      const resolved = isReference(value) ? ` (\`${range}\`)` : ''
      const sets = `\`${field}\` in ${projectPath(workDir, file)} sets \`${selector}\` to \`${value}\`${resolved}`
      if (admits(range, needed)) {
        if (!blocksUpgrade(override)) return []
        return [
          `${sets}, and the project also depends on \`${target.name}\` directly. npm fails to upgrade it to \`${needed}\` while the override is there. ${fix(needed)}`,
        ]
      }
      return [
        `${sets}, but Studio v7 needs \`${target.name}@${needed}\`. ${manager} can still install \`${range}\`, now or later, such as in a fresh checkout, or fail to install. ${fix(needed)}`,
      ]
    }),
  )
}
