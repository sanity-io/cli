import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {type DeployedResource, type DeployedStack, StackReadError} from '@sanity/blueprints/resolve'
import {
  RESOURCE_BINDINGS_ENV,
  RESOURCE_BINDINGS_ERROR_ENV,
  type ResourceBinding,
} from '@sanity/cli-core/tasks'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {getDeployedStack} from '../../services/blueprints.js'
import {inspectCheckoutBlueprint} from '../../util/checkoutBlueprint.js'
import {createStudioStackWarning} from '../../util/studioStackWarning.js'
import {
  createResourceBindingsResolver,
  prepareResourceBindings,
  readResourceBindings,
  usesResourceDiscovery,
} from '../resourceBindings.js'

const spinnerTexts = vi.hoisted((): string[] => [])
vi.mock('@sanity/cli-core/ux', () => {
  const progress = {start: () => progress, stop: () => progress, succeed: () => progress}
  return {
    spinner: (text: string) => {
      spinnerTexts.push(text)
      return progress
    },
  }
})
vi.mock('../../services/blueprints.js', () => ({getDeployedStack: vi.fn()}))
vi.mock('../../util/checkoutBlueprint.js', () => ({inspectCheckoutBlueprint: vi.fn()}))

const BINDINGS: ResourceBinding[] = [
  {id: 'abcd1234', name: 'demo-project', type: 'sanity.project'},
  {id: 'abcd1234:production', name: 'demo-dataset', type: 'sanity.project.dataset'},
]

function deployedStack(resources: Omit<DeployedResource, 'id'>[]): DeployedStack {
  return {
    id: 'st-1',
    name: 'demo',
    resources: resources.map((resource, index) => ({...resource, id: `res-${index}`})),
    scopeId: 'abcd1234',
    scopeType: 'project',
  }
}

afterEach(() => {
  spinnerTexts.length = 0
  vi.resetAllMocks()
  delete process.env[RESOURCE_BINDINGS_ENV]
  delete process.env[RESOURCE_BINDINGS_ERROR_ENV]
})

describe('createResourceBindingsResolver', () => {
  test('reads once and hands the bindings to later studio workers', async () => {
    const read = vi.fn().mockResolvedValue(BINDINGS)
    const resolve = createResourceBindingsResolver('/studio', read)

    await expect(resolve()).resolves.toStrictEqual(BINDINGS)
    await expect(resolve()).resolves.toStrictEqual(BINDINGS)

    expect(read).toHaveBeenCalledTimes(1)
    expect(read).toHaveBeenCalledWith('/studio')
    expect(JSON.parse(process.env[RESOURCE_BINDINGS_ENV] ?? '')).toStrictEqual(BINDINGS)
    expect(process.env[RESOURCE_BINDINGS_ERROR_ENV]).toBeUndefined()
  })

  test('hands the error to later studio workers and retries on the next call', async () => {
    const read = vi
      .fn()
      .mockRejectedValueOnce(new Error('not deployed'))
      .mockResolvedValueOnce(BINDINGS)
    const resolve = createResourceBindingsResolver('/studio', read)

    await expect(resolve()).rejects.toThrow('not deployed')
    expect(process.env[RESOURCE_BINDINGS_ERROR_ENV]).toBe('not deployed')
    expect(process.env[RESOURCE_BINDINGS_ENV]).toBeUndefined()

    await expect(resolve()).resolves.toStrictEqual(BINDINGS)
    expect(process.env[RESOURCE_BINDINGS_ERROR_ENV]).toBeUndefined()
    expect(process.env[RESOURCE_BINDINGS_ENV]).toBe(JSON.stringify(BINDINGS))
    expect(read).toHaveBeenCalledTimes(2)
  })
})

const LINK = {
  directory: '/repo',
  scopeId: 'abcd1234',
  scopeType: 'project' as const,
  stackId: 'st-1',
}

const DISCOVERY_CONFIG = `import {resources} from '@sanity/blueprints/discovery'
export default {projectId: resources.project('demo-project')}
`

let studioDir: string

beforeEach(async () => {
  studioDir = await mkdtemp(path.join(tmpdir(), 'resource-bindings-'))
})

afterEach(async () => {
  await rm(studioDir, {force: true, recursive: true})
})

async function writeStudioFile(relativePath: string, source: string) {
  const filePath = path.join(studioDir, relativePath)
  await mkdir(path.dirname(filePath), {recursive: true})
  await writeFile(filePath, source)
}

describe('prepareResourceBindings', () => {
  test('uses the declaring Blueprint Stack when the Studio directory has its own link', async () => {
    const blueprintDirectory = path.dirname(studioDir)
    vi.mocked(inspectCheckoutBlueprint).mockImplementation((directory) =>
      directory === blueprintDirectory ? LINK : {...LINK, stackId: 'st-decoy'},
    )
    vi.mocked(getDeployedStack).mockResolvedValue(
      deployedStack(BINDINGS.map(({id, name, type}) => ({externalId: id, name, type}))),
    )
    await writeStudioFile('sanity.config.ts', DISCOVERY_CONFIG)

    await prepareResourceBindings(studioDir, {blueprintDirectory})

    expect(getDeployedStack).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({stackId: LINK.stackId}),
    )
    expect(JSON.parse(process.env[RESOURCE_BINDINGS_ENV] ?? '')).toEqual(BINDINGS)
  })

  test('says to deploy when a blueprint without a Stack link uses discovery', async () => {
    vi.mocked(inspectCheckoutBlueprint).mockReturnValue(undefined)
    await writeStudioFile('sanity.config.ts', DISCOVERY_CONFIG)

    const plugin = await prepareResourceBindings(studioDir)
    const load = plugin.load as (id: string) => Promise<string | null>

    expect(plugin.name).toBe('sanity/resource-bindings')
    expect(getDeployedStack).not.toHaveBeenCalled()
    expect(process.env[RESOURCE_BINDINGS_ERROR_ENV]).toMatch(/No Stack is linked/)
    await expect(load('\0sanity-resource-bindings:@sanity/blueprints/discovery')).rejects.toThrow(
      /No Stack is linked[\s\S]*sanity blueprints deploy/,
    )
  })

  test('ignores an unreadable Stack link when the studio does not use discovery', async () => {
    vi.mocked(inspectCheckoutBlueprint).mockReturnValue({
      directory: '/repo',
      error: new SyntaxError('Unexpected token } in JSON'),
    })
    await writeStudioFile('sanity.config.ts', `export default {projectId: 'abc123'}`)

    const plugin = await prepareResourceBindings(studioDir)

    expect(plugin.name).toBe('sanity/resource-bindings')
    expect(process.env[RESOURCE_BINDINGS_ERROR_ENV]).toMatch(/outside `sanity\.config\.\*`/)
  })

  test('explains an unreadable Stack link where discovery is imported', async () => {
    const error = new SyntaxError('Unexpected token } in JSON')
    vi.mocked(inspectCheckoutBlueprint).mockReturnValue({
      directory: path.resolve('blueprint'),
      error,
    })
    await writeStudioFile('sanity.config.ts', DISCOVERY_CONFIG)

    const plugin = await prepareResourceBindings(studioDir, {showProgress: true})
    const load = plugin.load as (id: string) => Promise<string | null>

    expect(spinnerTexts).toStrictEqual(['Reading Blueprint Stack'])
    await expect(load('\0sanity-resource-bindings:@sanity/blueprints/discovery')).rejects.toThrow(
      `The Stack link in \`${path.resolve('blueprint', '.sanity', 'blueprint.config.json')}\` contains invalid JSON. Run \`sanity blueprints config --edit\` to repair it.`,
    )
    await expect(readResourceBindings(studioDir)).rejects.toHaveProperty('cause', error)
    expect(getDeployedStack).not.toHaveBeenCalled()
  })

  test('does not read the Stack when the studio does not use discovery', async () => {
    vi.mocked(inspectCheckoutBlueprint).mockReturnValue(LINK)
    await writeStudioFile('sanity.config.ts', `export default {projectId: 'abc123'}`)

    await prepareResourceBindings(studioDir)

    expect(getDeployedStack).not.toHaveBeenCalled()
    expect(process.env[RESOURCE_BINDINGS_ENV]).toBeUndefined()
  })

  test('tells workers to import discovery in sanity.config until a later import reads the Stack', async () => {
    vi.mocked(inspectCheckoutBlueprint).mockReturnValue(LINK)
    vi.mocked(getDeployedStack).mockResolvedValue(
      deployedStack([{externalId: 'abcd1234', name: 'demo-project', type: 'sanity.project'}]),
    )
    await writeStudioFile('sanity.config.ts', `export default {projectId: 'abc123'}`)

    const plugin = await prepareResourceBindings(studioDir)

    expect(process.env[RESOURCE_BINDINGS_ERROR_ENV]).toBe(
      "Couldn't load the Blueprint resources that this studio looks up with `resources`.\n" +
        'This studio imports `@sanity/blueprints/discovery` outside `sanity.config.*`. Import it in `sanity.config.*` too.',
    )
    expect(process.env[RESOURCE_BINDINGS_ENV]).toBeUndefined()

    const load = plugin.load as (id: string) => Promise<string | null>
    await load('\0sanity-resource-bindings:/repo/node_modules/@sanity/blueprints/discovery.js')

    expect(process.env[RESOURCE_BINDINGS_ERROR_ENV]).toBeUndefined()
    expect(JSON.parse(process.env[RESOURCE_BINDINGS_ENV] ?? '')).toStrictEqual([
      {id: 'abcd1234', name: 'demo-project', type: 'sanity.project'},
    ])
  })

  test('warns once for a conflicting Studio link when a lazy read retries', async () => {
    const blueprintDirectory = path.dirname(studioDir)
    const link = {...LINK, directory: blueprintDirectory}
    vi.mocked(inspectCheckoutBlueprint).mockImplementation((directory) =>
      directory === blueprintDirectory
        ? link
        : {...link, directory: studioDir, stackId: 'st-decoy'},
    )
    vi.mocked(getDeployedStack)
      .mockRejectedValueOnce(new Error('network unavailable'))
      .mockResolvedValueOnce(
        deployedStack([{externalId: 'abcd1234', name: 'demo-project', type: 'sanity.project'}]),
      )
    await writeStudioFile('sanity.config.ts', 'export default {projectId: "abc123"}')
    const warn = vi.fn()
    const plugin = await prepareResourceBindings(studioDir, {
      blueprintDirectory,
      onStackResolved: createStudioStackWarning({commandId: 'dev', warn, workDir: studioDir}),
    })

    expect(warn).not.toHaveBeenCalled()
    const load = plugin.load as (id: string) => Promise<string | null>
    const discoveryId = '\0sanity-resource-bindings:@sanity/blueprints/discovery'
    await expect(load(discoveryId)).rejects.toThrow('network unavailable')
    await load(discoveryId)
    expect(getDeployedStack).toHaveBeenCalledTimes(2)
    expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('ignores Stack st-decoy'))
  })

  test('reads the Stack up front and hands the bindings to studio workers when discovery is used', async () => {
    vi.mocked(inspectCheckoutBlueprint).mockReturnValue(LINK)
    vi.mocked(getDeployedStack).mockResolvedValue(
      deployedStack([
        {externalId: 'abcd1234', name: 'demo-project', type: 'sanity.project'},
        {externalId: 'abcd1234:production', name: 'demo-dataset', type: 'sanity.project.dataset'},
      ]),
    )
    await writeStudioFile('sanity.config.ts', DISCOVERY_CONFIG)

    const plugin = await prepareResourceBindings(studioDir)

    expect(plugin.name).toBe('sanity/resource-bindings')
    expect(getDeployedStack).toHaveBeenCalledTimes(1)
    expect(JSON.parse(process.env[RESOURCE_BINDINGS_ENV] ?? '')).toStrictEqual(BINDINGS)
  })

  test('shows a spinner only when asked, so it never runs next to the dev server spinner', async () => {
    vi.mocked(inspectCheckoutBlueprint).mockReturnValue(LINK)
    vi.mocked(getDeployedStack).mockResolvedValue(
      deployedStack([{externalId: 'abcd1234', name: 'demo-project', type: 'sanity.project'}]),
    )
    await writeStudioFile('sanity.config.ts', DISCOVERY_CONFIG)

    await prepareResourceBindings(studioDir)
    expect(spinnerTexts).toStrictEqual([])

    await prepareResourceBindings(studioDir, {showProgress: true})
    expect(spinnerTexts).toStrictEqual(['Reading Blueprint Stack st-1'])
  })

  test('hands the error to studio workers when the Stack cannot be read', async () => {
    vi.mocked(inspectCheckoutBlueprint).mockReturnValue(LINK)
    vi.mocked(getDeployedStack).mockRejectedValue(new StackReadError('st-1', 403, 'forbidden'))
    await writeStudioFile('sanity.config.ts', DISCOVERY_CONFIG)

    const plugin = await prepareResourceBindings(studioDir)

    expect(plugin.name).toBe('sanity/resource-bindings')
    expect(process.env[RESOURCE_BINDINGS_ERROR_ENV]).toMatch(/You don't have access to Stack st-1/)
  })
  test('reuses a failed up-front read on the first import and retries on the next', async () => {
    vi.mocked(inspectCheckoutBlueprint).mockReturnValue(LINK)
    vi.mocked(getDeployedStack)
      .mockRejectedValueOnce(new StackReadError('st-1', 503, 'unavailable'))
      .mockResolvedValueOnce(
        deployedStack([{externalId: 'abcd1234', name: 'demo-project', type: 'sanity.project'}]),
      )
    await writeStudioFile('sanity.config.ts', DISCOVERY_CONFIG)

    const plugin = await prepareResourceBindings(studioDir)
    const load = plugin.load as (id: string) => Promise<string | null>
    const discoveryId = '\0sanity-resource-bindings:@sanity/blueprints/discovery'

    await expect(load(discoveryId)).rejects.toThrow("Stack st-1 couldn't be read (503)")
    expect(getDeployedStack).toHaveBeenCalledTimes(1)

    await expect(load(discoveryId)).resolves.toContain('abcd1234')
    expect(getDeployedStack).toHaveBeenCalledTimes(2)
  })
})

describe('usesResourceDiscovery', () => {
  test('finds discovery imported in sanity.config', async () => {
    await writeStudioFile('sanity.config.tsx', DISCOVERY_CONFIG)

    await expect(usesResourceDiscovery(studioDir)).resolves.toBe(true)
  })

  test('finds the deprecated @sanity/resource-bindings package', async () => {
    await writeStudioFile('sanity.config.js', `import {resources} from '@sanity/resource-bindings'`)

    await expect(usesResourceDiscovery(studioDir)).resolves.toBe(true)
  })

  test('ignores a commented-out import and a mention in a string', async () => {
    await writeStudioFile(
      'sanity.config.ts',
      `// import {resources} from '@sanity/blueprints/discovery'
/* import {resources} from '@sanity/resource-bindings' */
const note = 'see @sanity/blueprints/discovery'
export default {projectId: 'abc123', note}
`,
    )

    await expect(usesResourceDiscovery(studioDir)).resolves.toBe(false)
  })

  test.each([
    ['a dynamic import', `const discovery = import('@sanity/blueprints/discovery')`],
    ['require()', `const {resources} = require('@sanity/blueprints/discovery')`],
    ['a re-export', `export {resources} from '@sanity/blueprints/discovery'`],
  ])('finds discovery loaded with %s', async (_label, source) => {
    await writeStudioFile('sanity.config.js', source)

    await expect(usesResourceDiscovery(studioDir)).resolves.toBe(true)
  })

  test('finds discovery in a sanity.config.tsx with JSX', async () => {
    await writeStudioFile(
      'sanity.config.tsx',
      `import {resources} from '@sanity/blueprints/discovery'
const Logo = () => <svg />
export default {projectId: resources.project('demo-project'), icon: Logo}
`,
    )

    await expect(usesResourceDiscovery(studioDir)).resolves.toBe(true)
  })

  test('reads only sanity.config, not the other source files', async () => {
    await writeStudioFile('sanity.config.ts', `export default {projectId: 'abc123'}`)
    await writeStudioFile('src/structure/helpers.ts', DISCOVERY_CONFIG)

    await expect(usesResourceDiscovery(studioDir)).resolves.toBe(false)
  })

  test('is false without a sanity.config', async () => {
    await writeStudioFile('src/App.tsx', DISCOVERY_CONFIG)

    await expect(usesResourceDiscovery(studioDir)).resolves.toBe(false)
  })
})

describe('readResourceBindings', () => {
  const link = {
    directory: '/repo',
    scopeId: 'abcd1234',
    scopeType: 'project' as const,
    stackId: 'st-1',
  }

  test('returns the deployed resources that have an external ID', async () => {
    vi.mocked(inspectCheckoutBlueprint).mockReturnValue(link)
    vi.mocked(getDeployedStack).mockResolvedValue(
      deployedStack([
        {externalId: 'abcd1234', name: 'demo-project', type: 'sanity.project'},
        {externalId: 'abcd1234:production', name: 'demo-dataset', type: 'sanity.project.dataset'},
        {name: 'pending', type: 'sanity.project.cors'},
      ]),
    )

    await expect(readResourceBindings('/repo/studio')).resolves.toStrictEqual(BINDINGS)
    expect(getDeployedStack).toHaveBeenCalledWith({
      scopeId: 'abcd1234',
      scopeType: 'project',
      stackId: 'st-1',
      timeout: {headers: 30_000, total: 120_000},
    })
  })

  test('reports the exact Stack used for discovery before reading its resources', async () => {
    vi.mocked(inspectCheckoutBlueprint).mockReturnValueOnce(link)
    vi.mocked(getDeployedStack).mockResolvedValue(
      deployedStack([{externalId: 'abcd1234', name: 'demo-project', type: 'sanity.project'}]),
    )
    const onStackResolved = vi.fn()

    await readResourceBindings('/repo', onStackResolved)

    expect(onStackResolved).toHaveBeenCalledExactlyOnceWith(link)
    expect(onStackResolved).toHaveBeenCalledBefore(vi.mocked(getDeployedStack))
  })

  test('says a deploy is needed when no resource has an ID', async () => {
    vi.mocked(inspectCheckoutBlueprint).mockReturnValue(link)
    vi.mocked(getDeployedStack).mockResolvedValue(
      deployedStack([{name: 'demo-project', type: 'sanity.project'}]),
    )

    await expect(readResourceBindings('/repo/studio')).rejects.toThrow(
      /Stack st-1 hasn't been deployed yet[\s\S]*sanity blueprints deploy/,
    )
  })

  test('says how to link a Stack when there is none', async () => {
    vi.mocked(inspectCheckoutBlueprint).mockReturnValue(undefined)

    await expect(readResourceBindings('/repo/studio')).rejects.toThrow(
      /No Stack is linked to \/repo\/studio/,
    )
    expect(getDeployedStack).not.toHaveBeenCalled()
  })

  test('says how to fix an incomplete Stack link', async () => {
    vi.mocked(inspectCheckoutBlueprint).mockReturnValue({
      directory: path.resolve('blueprint'),
      incompleteLink: true,
      missing: ['stackId'],
    })

    await expect(readResourceBindings('/repo/studio')).rejects.toThrow(
      `The Stack link in \`${path.resolve('blueprint', '.sanity', 'blueprint.config.json')}\` needs a valid \`stackId\`. Run \`sanity blueprints config --edit\` to repair it.`,
    )
  })

  test.each([
    [401, "Your login wasn't accepted"],
    [403, "You don't have access to Stack st-1"],
    [404, "Stack st-1 wasn't found"],
    [503, "Stack st-1 couldn't be read (503)"],
  ])('explains a %i from the Stack API', async (status, message) => {
    vi.mocked(inspectCheckoutBlueprint).mockReturnValue(link)
    vi.mocked(getDeployedStack).mockRejectedValue(new StackReadError('st-1', status, 'failed'))

    await expect(readResourceBindings('/repo/studio')).rejects.toThrow(message)
  })

  test('explains a timed out Stack read', async () => {
    vi.mocked(inspectCheckoutBlueprint).mockReturnValue(link)
    const timeout = Object.assign(new Error('Request timed out'), {name: 'TimeoutError'})
    vi.mocked(getDeployedStack).mockRejectedValue(new Error('fetch failed', {cause: timeout}))

    await expect(readResourceBindings('/repo/studio')).rejects.toThrow(
      "Stack st-1 couldn't be read (timed out). Check your connection and try again.",
    )
  })

  test('passes other errors through', async () => {
    vi.mocked(inspectCheckoutBlueprint).mockReturnValue(link)
    vi.mocked(getDeployedStack).mockRejectedValue(
      new Error('You must login first - run "sanity login"'),
    )

    await expect(readResourceBindings('/repo/studio')).rejects.toThrow(
      'You must login first - run "sanity login"',
    )
  })
})
