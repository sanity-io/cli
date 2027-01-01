import {type SpawnOptions, type StdioOptions} from 'node:child_process'
import {mkdir, readFile, rm, writeFile} from 'node:fs/promises'
import {basename, dirname, join} from 'node:path'

import {exitCodes, getStudioConfig} from '@sanity/cli-core'
import {mockApi, testCommand, testFixture} from '@sanity/cli-test'
import {beforeEach, describe, expect, test, vi} from 'vitest'

import {ValidateDocumentsCommand} from '../../../src/commands/documents/validate.js'
import {ExecCommand} from '../../../src/commands/exec.js'
import {List as GraphQLList} from '../../../src/commands/graphql/list.js'
import {Undeploy as GraphQLUndeploy} from '../../../src/commands/graphql/undeploy.js'
import {ManageCommand} from '../../../src/commands/manage.js'
import {ExtractManifestCommand} from '../../../src/commands/manifest/extract.js'
import {DeploySchemaCommand} from '../../../src/commands/schemas/deploy.js'
import {ExtractSchemaCommand} from '../../../src/commands/schemas/extract.js'
import {SchemaValidate} from '../../../src/commands/schemas/validate.js'
import {GRAPHQL_API_VERSION} from '../../../src/services/graphql.js'
import {withBlueprintResourceBindings} from '../../../src/util/withBlueprintResourceBindings.js'

const {getDeployedStack, promptForProject} = vi.hoisted(() => ({
  getDeployedStack: vi.fn(),
  promptForProject: vi.fn(),
}))
vi.mock('../../../src/prompts/promptForProject.js', () => ({promptForProject}))
vi.mock('../../../src/services/blueprints.js', () => ({getDeployedStack}))

vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>()
  return {
    ...actual,
    spawn: (command: string, args: string[], options: SpawnOptions) => {
      const stdio: StdioOptions =
        Array.isArray(options.stdio) && options.stdio.includes('ipc')
          ? ['inherit', 'pipe', 'pipe', 'ipc']
          : ['inherit', 'pipe', 'pipe']
      const proc = actual.spawn(command, args, {...options, stdio})
      proc.stdout?.pipe(process.stdout)
      proc.stderr?.pipe(process.stderr)
      return proc
    },
  }
})

const projectId = 'abcd1234'
const dataset = 'published'
const cliConfigFile = 'sanity.cli.ts'
const linkFile = '.sanity/blueprint.config.json'
const blueprintFile = 'sanity.blueprint.json'
const studioDeclaration = {name: 'studio', root: '.', type: 'sanity.studio'}
const bindingsSource = `import {resources} from '@sanity/blueprints/discovery'
export const projectId = resources.project('demo-project')
export const dataset = resources.dataset('demo-dataset')
`
const configSource = `import {defineConfig} from 'sanity'
import {dataset, projectId} from './bindings'
export default defineConfig({
  dataset,
  projectId,
  schema: {types: [{name: 'article', type: 'document', fields: [{name: 'title', type: 'string'}]}]},
})
`

function deployedStack(project: string, targetDataset: string) {
  return {
    resources: [
      {externalId: project, name: 'demo-project', type: 'sanity.project'},
      {
        externalId: `${project}:${targetDataset}`,
        name: 'demo-dataset',
        type: 'sanity.project.dataset',
      },
    ],
  }
}

async function createStudio(stackId: string) {
  const path = await testFixture('basic-studio')
  await mkdir(join(path, '.sanity'), {recursive: true})
  await Promise.all([
    rm(join(path, cliConfigFile)),
    writeFile(join(path, blueprintFile), JSON.stringify({resources: [studioDeclaration]})),
    writeFile(join(path, linkFile), JSON.stringify({projectId, stackId})),
    writeFile(join(path, 'bindings.ts'), bindingsSource),
    writeFile(join(path, 'sanity.config.ts'), configSource),
  ])
  return path
}

describe('Studio resource bindings', {timeout: 60_000}, () => {
  let cwd: string

  beforeEach(async () => {
    promptForProject.mockReset()
    getDeployedStack.mockReset().mockResolvedValue(deployedStack(projectId, dataset))
    cwd = await createStudio('ST-first')
    process.chdir(cwd)
  })

  test.each([
    {flags: [], source: 'the project root'},
    {flags: ['--config-path', 'custom.config.ts'], source: 'an explicit config path'},
  ])('extracts schema from $source without a CLI config', async ({flags}) => {
    if (flags.length > 0) {
      await rm(join(cwd, 'sanity.config.ts'))
      await writeFile(join(cwd, 'custom.config.ts'), configSource)
    }

    const {error} = await testCommand(ExtractSchemaCommand, flags)

    if (error) throw error
    const schema = JSON.parse(await readFile(join(cwd, 'schema.json'), 'utf8'))
    expect(schema).toEqual(expect.arrayContaining([expect.objectContaining({name: 'article'})]))
    expect(getDeployedStack).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({scopeId: projectId, stackId: 'ST-first'}),
    )
  })

  test('writes the deployed project ID and dataset into the manifest', async () => {
    const {error} = await testCommand(ExtractManifestCommand, ['--path', './manifest'])

    if (error) throw error
    const manifest = JSON.parse(
      await readFile(join(cwd, 'manifest', 'create-manifest.json'), 'utf8'),
    )
    expect(manifest.workspaces).toEqual([expect.objectContaining({dataset, projectId})])
  })

  test('reports a usage error when a Studio opts out and still imports discovery', async () => {
    await writeFile(
      join(cwd, 'sanity.config.ts'),
      `import '@sanity/blueprints/discovery'\n${configSource}`,
    )
    const {error} = await testCommand(ExtractManifestCommand, ['--no-blueprints'])

    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    expect(error?.message).toContain('Rerun without `--no-blueprints`.')
    expect(getDeployedStack).not.toHaveBeenCalled()
  })

  test('uses the deployed app ID from sanity.cli when the Blueprint omits the Studio', async () => {
    await Promise.all([
      writeFile(join(cwd, blueprintFile), JSON.stringify({resources: []})),
      writeFile(
        join(cwd, cliConfigFile),
        'export default {deployment: {appId: "existing-studio"}}',
      ),
      writeFile(
        join(cwd, 'sanity.config.ts'),
        `import '@sanity/blueprints/discovery'\n${configSource}`,
      ),
    ])

    const {error} = await testCommand(ExtractManifestCommand, [])

    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    expect(error?.message).toContain('ownershipAction: {type: "attach", id: "existing-studio"')
    expect(getDeployedStack).not.toHaveBeenCalled()
  })

  test('prints the Dashboard URL from the Studio without a CLI config', async () => {
    const {error, stdout} = await testCommand(ManageCommand, ['--print-url'])

    if (error) throw error
    expect(stdout.trim()).toMatch(new RegExp(`/manage/project/${projectId}$`))
  })

  test('lists GraphQL endpoints for the project from the Studio in classic mode', async () => {
    const request = mockApi({
      apiVersion: GRAPHQL_API_VERSION,
      projectId,
      uri: '/apis/graphql',
    }).reply(200, [])

    const {error, stdout} = await testCommand(GraphQLList, [], {
      mocks: {token: 'test-token'},
    })

    if (error) throw error
    expect(request.isDone()).toBe(true)
    expect(stdout).toContain("This project doesn't have any GraphQL endpoints deployed.")
  })

  test('falls back to project selection when GraphQL list cannot resolve Studio bindings', async () => {
    await rm(join(cwd, linkFile))
    const selectedProject = 'wxyz6789'
    promptForProject.mockResolvedValue(selectedProject)
    const request = mockApi({
      apiVersion: GRAPHQL_API_VERSION,
      projectId: selectedProject,
      uri: '/apis/graphql',
    }).reply(200, [])

    const {error} = await testCommand(GraphQLList, [], {
      mocks: {token: 'test-token'},
    })

    if (error) throw error
    expect(promptForProject).toHaveBeenCalledOnce()
    expect(request.isDone()).toBe(true)
  })

  test('undeploys a configured GraphQL API from the declared Studio target', async () => {
    await writeFile(
      join(cwd, cliConfigFile),
      "export default {graphql: [{id: 'public', tag: 'public'}]}",
    )
    const request = mockApi({
      apiVersion: GRAPHQL_API_VERSION,
      method: 'delete',
      projectId,
      uri: '/apis/graphql/published/public',
    }).reply(204)

    const {error, stderr} = await testCommand(
      GraphQLUndeploy,
      ['--blueprints', '--api', 'public', '--force'],
      {mocks: {token: 'test-token'}},
    )

    if (error) throw error
    expect(stderr).toContain(
      'Deleting the GraphQL API for dataset "published" in project "abcd1234"',
    )
    expect(request.isDone()).toBe(true)
    expect(getDeployedStack).toHaveBeenCalledOnce()
  })

  test('validates a document through the streaming Studio worker', async () => {
    await writeFile(
      join(cwd, 'articles.ndjson'),
      JSON.stringify({_id: 'article-1', _type: 'article', title: 'A published article'}) + '\n',
    )

    const {error} = await testCommand(
      ValidateDocumentsCommand,
      ['--file', 'articles.ndjson', '--format', 'ndjson'],
      {mocks: {token: 'test-token'}},
    )

    if (error) throw error
    expect(getDeployedStack).toHaveBeenCalledOnce()
  })

  test('validates a literal Studio config without reading the linked Stack', async () => {
    await writeFile(
      join(cwd, 'bindings.ts'),
      `export const projectId = '${projectId}'\nexport const dataset = '${dataset}'\n`,
    )

    const {error, stdout} = await testCommand(SchemaValidate, ['--format', 'json'])

    if (error) throw error
    expect(JSON.parse(stdout)).toEqual([])
    expect(getDeployedStack).not.toHaveBeenCalled()
  })

  test('reports how to link a Stack when an import needs one', async () => {
    await rm(join(cwd, linkFile))

    const {error} = await testCommand(SchemaValidate, ['--format', 'json'])

    expect(error?.message).toContain('No Stack is linked')
    expect(error?.message).toContain('sanity blueprints config --edit')
    expect(getDeployedStack).not.toHaveBeenCalled()
  })

  test('does not load bindings when the Blueprint declares a different Studio', async () => {
    await writeFile(
      join(cwd, blueprintFile),
      JSON.stringify({resources: [{...studioDeclaration, root: './other-studio'}]}),
    )
    await writeFile(
      join(cwd, 'sanity.config.ts'),
      configSource.replace("import {dataset, projectId} from './bindings'", bindingsSource),
    )

    const {error} = await testCommand(SchemaValidate, ['--format', 'json'])

    expect(error?.message).toContain('Declare this Studio')
    expect(getDeployedStack).not.toHaveBeenCalled()
  })

  test('uses the Stack linked beside the Blueprint that declares the Studio', async () => {
    const studioDir = join(cwd, 'studio')
    await mkdir(studioDir)
    await Promise.all([
      writeFile(join(studioDir, 'sanity.config.ts'), configSource),
      writeFile(join(studioDir, 'bindings.ts'), bindingsSource),
      writeFile(
        join(cwd, blueprintFile),
        JSON.stringify({resources: [{...studioDeclaration, root: basename(studioDir)}]}),
      ),
      rm(join(cwd, 'sanity.config.ts')),
    ])
    await mkdir(dirname(join(studioDir, linkFile)), {recursive: true})
    await writeFile(join(studioDir, linkFile), JSON.stringify({projectId, stackId: 'ST-unrelated'}))
    process.chdir(studioDir)

    const {error} = await testCommand(SchemaValidate, ['--format', 'json'])

    if (error) throw error
    expect(getDeployedStack).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({stackId: 'ST-first'}),
    )
  })

  test('uses the default discovery error outside a Blueprint', async () => {
    await Promise.all([rm(join(cwd, blueprintFile)), rm(join(cwd, linkFile))])

    const {error} = await testCommand(SchemaValidate, ['--format', 'json'])

    expect(error?.message, error?.message).toContain("Can't look up")
    expect(getDeployedStack).not.toHaveBeenCalled()
  })

  test.each([
    {args: ['--no-blueprints'], env: undefined, label: '--no-blueprints'},
    {args: [], env: 'false', label: 'the environment variable'},
  ])('honors the manifest opt-out through $label', async ({args, env}) => {
    vi.stubEnv('SANITY_CLI_BLUEPRINTS_ENABLED', env)

    try {
      const {error} = await testCommand(ExtractManifestCommand, args)

      expect(error?.message, error?.message).toContain("Can't look up")
      expect(getDeployedStack).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllEnvs()
    }
  })

  test('does not add Stack bindings to direct schema deployment', async () => {
    const {error} = await testCommand(DeploySchemaCommand, [])

    expect(error?.message, error?.message).toContain("Can't look up")
    expect(getDeployedStack).not.toHaveBeenCalled()
  })

  test.each([
    {args: [], declared: true, resolves: true},
    {args: ['--no-blueprints'], declared: true, resolves: false},
    {args: [], declared: false, resolves: false},
  ])('runs exec with declaration=$declared and flags $args', async ({args, declared, resolves}) => {
    if (!declared) await writeFile(join(cwd, blueprintFile), '{"resources":[]}')
    await writeFile(
      join(cwd, 'report.ts'),
      `const deadline = setTimeout(() => {
  throw new Error('Timed out loading Blueprint bindings')
}, 10_000).unref()
if (process.connected) process.send('script-message-before-discovery')
const {dataset, projectId} = await import('./bindings')
process.send?.('script-message-after-discovery')
process.disconnect?.()
clearTimeout(deadline)
console.log(projectId + '/' + dataset)
`,
    )

    const {error, stderr, stdout} = await testCommand(ExecCommand, [...args, 'report.ts'])

    if (resolves) {
      expect(error, stderr).toBeUndefined()
      expect(stdout.trim()).toBe(`${projectId}/${dataset}`)
      expect(getDeployedStack).toHaveBeenCalledOnce()
    } else {
      expect(error).toBeDefined()
      expect(stderr, stderr).toContain("Can't look up")
      expect(getDeployedStack).not.toHaveBeenCalled()
    }
  })

  describe('exec in a nested Studio', () => {
    const studioLink = {projectId: 'wxyz6789', stackId: 'ST-nested'}

    beforeEach(async () => {
      const studio = join(cwd, 'nested-studio')
      await mkdir(join(studio, '.sanity'), {recursive: true})
      await Promise.all([
        writeFile(
          join(cwd, blueprintFile),
          JSON.stringify({resources: [{...studioDeclaration, root: 'nested-studio'}]}),
        ),
        writeFile(join(studio, 'sanity.config.ts'), configSource),
        writeFile(join(studio, 'bindings.ts'), bindingsSource),
        writeFile(
          join(studio, 'report.ts'),
          "import {dataset, projectId} from './bindings'\nconsole.log(projectId + '/' + dataset)",
        ),
      ])
      process.chdir(studio)
    })

    async function runReport() {
      const {error, stderr, stdout} = await testCommand(ExecCommand, ['report.ts'])

      expect(error, stderr).toBeUndefined()
      expect(stdout.trim()).toBe(`${projectId}/${dataset}`)
      expect(getDeployedStack).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({scopeId: projectId, stackId: 'ST-first'}),
      )
      return stderr.replaceAll(/\s*\n\s*[›»]?\s*/g, ' ')
    }

    test('warns once about the ignored Studio Stack and uses the Blueprint Stack', async () => {
      await writeFile(linkFile, JSON.stringify(studioLink))

      const warning = await runReport()

      expect(warning.match(/Warning: `sanity exec`/g)).toHaveLength(1)
      expect(warning).toContain("uses the Blueprint's Stack ST-first (project abcd1234)")
      expect(warning).toContain('ignores Stack ST-nested (project wxyz6789)')
      expect(warning).not.toContain('different project or dataset')
      expect(warning).toContain('`sanity blueprints config --edit` in `..`')
    })

    test.each([
      {label: 'no local link', link: undefined},
      {label: 'a matching link', link: {projectId, stackId: 'ST-first'}},
    ])('uses the Blueprint Stack without warning for $label', async ({link}) => {
      if (link) await writeFile(linkFile, JSON.stringify(link))

      expect(await runReport()).not.toContain('sanity exec')
    })

    test('warns when the Stack ID matches but the scope differs', async () => {
      await writeFile(linkFile, JSON.stringify({organizationId: 'org-123', stackId: 'ST-first'}))

      expect(await runReport()).toContain('ST-first (organization org-123)')
    })

    test('warns about a broken Studio link without printing its contents', async () => {
      await writeFile(linkFile, 'invalid-json-private-content')

      const warning = await runReport()

      expect(warning).toContain('invalid Stack link')
      expect(warning).not.toContain('invalid-json-private-content')
    })

    test('never falls back to the Studio link when the Blueprint is unlinked', async () => {
      await rm(join(cwd, linkFile))
      await writeFile(linkFile, JSON.stringify(studioLink))

      const {error, stderr} = await testCommand(ExecCommand, ['report.ts'])

      expect(error).toBeDefined()
      expect(stderr).toContain('No Stack is linked')
      expect(getDeployedStack).not.toHaveBeenCalled()
    })

    test('skips the warning and Stack read when the script does not use discovery', async () => {
      await writeFile(linkFile, JSON.stringify(studioLink))
      await writeFile('report.ts', "console.log('ready')")

      const {error, stderr, stdout} = await testCommand(ExecCommand, ['report.ts'])

      expect(error, stderr).toBeUndefined()
      expect(stdout.trim()).toBe('ready')
      expect(stderr).not.toContain('ST-nested')
      expect(getDeployedStack).not.toHaveBeenCalled()
    })
  })

  test('resolves each Studio against its own Stack during concurrent reads', async () => {
    const otherCwd = await createStudio('ST-second')
    getDeployedStack.mockImplementation(async ({stackId}) =>
      stackId === 'ST-second'
        ? deployedStack('wxyz6789', 'staging')
        : deployedStack(projectId, dataset),
    )

    const result = await Promise.all(
      [cwd, otherCwd].map((workDir) =>
        withBlueprintResourceBindings({workDir}, () =>
          getStudioConfig(workDir, {resolvePlugins: false}),
        ),
      ),
    )

    expect(result).toEqual([
      expect.objectContaining({dataset, projectId}),
      expect.objectContaining({dataset: 'staging', projectId: 'wxyz6789'}),
    ])
  })
})
