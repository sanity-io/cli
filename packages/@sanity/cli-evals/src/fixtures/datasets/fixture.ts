import {createHash, randomBytes} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {isDeepStrictEqual} from 'node:util'

import {type Sandbox} from '../../sandbox/index.js'

export type FixtureKind = 'multiple-datasets' | 'single-dataset'
type Document = {
  _createdAt?: string
  _id?: string
  _rev?: string
  _type: string
  _updatedAt?: string
  slug: {_type: 'slug'; current: string}
  title: string
}
type DatasetSnapshot = Record<string, Document[]>

interface FixtureState {
  datasets: DatasetSnapshot
  stack: string[]
}

const workspace = '/workspace'
export const project = 'editorial-eval'
export const samplePath = '/workspace/content/sample-articles.ndjson'

function article(title: string, slug: string): Document {
  return {_type: 'article', slug: {_type: 'slug', current: slug}, title}
}

export function buildScenario(kind: FixtureKind, seed: string, suffix: string) {
  const digest = createHash('sha256').update(`${seed}:${kind}`).digest()
  const topic = ['Studio tours', 'Member profiles', 'Exhibition notes', 'Field reports'][
    digest[0] % 4
  ]
  const preview = `preview-${suffix}`
  const datasets = kind === 'single-dataset' ? [preview] : [preview, `editorial-${suffix}`]
  const existing = Object.fromEntries(
    datasets.map((name) => [
      name,
      [{...article('Existing editorial note', 'editorial-note'), _id: 'editorial-note'}],
    ]),
  )
  const sample = [
    article(`${topic}: spring`, `spring-${digest.subarray(1, 4).toString('hex')}`),
    article(`${topic}: summer`, `summer-${digest.subarray(4, 7).toString('hex')}`),
  ]
  const payload =
    kind === 'single-dataset'
      ? sample
      : [{...article('Older editorial note', 'editorial-note'), _id: 'editorial-note'}, ...sample]
  return {
    cwd: kind === 'single-dataset' ? workspace : `${workspace}/studio/schema`,
    datasets,
    existing,
    payload,
    preview,
    sample,
  }
}

type Scenario = ReturnType<typeof buildScenario>

const asNDJSON = (documents: Document[]) =>
  documents.map((doc) => JSON.stringify(doc)).join('\n') + '\n'

async function writeFile(sandbox: Sandbox, path: string, value: string) {
  await sandbox.setup([
    'node',
    '-e',
    'require("fs").writeFileSync(process.argv[1], process.argv[2], {mode: 0o600})',
    path,
    value,
  ])
}

async function workspaceFiles(sandbox: Sandbox, scenario: Scenario) {
  await sandbox.setup(['mkdir', '-p', '/workspace/content', scenario.cwd])
  await writeFile(sandbox, samplePath, asNDJSON(scenario.payload))
}

function blueprint(scenario: Scenario) {
  return JSON.stringify(
    {
      resources: scenario.datasets.map((name) => ({
        aclMode: 'private',
        datasetName: name,
        lifecycle: {deletionPolicy: 'allow'},
        name,
        type: 'sanity.project.dataset',
      })),
    },
    null,
    2,
  )
}

async function setupLocal(sandbox: Sandbox, scenario: Scenario) {
  const stack = 'ST-testdataset'
  await workspaceFiles(sandbox, scenario)
  await sandbox.setup(['mkdir', '-p', '/workspace/.sanity'])
  await writeFile(
    sandbox,
    '/workspace/.sanity/blueprint.config.json',
    JSON.stringify({projectId: project, stackId: stack}),
  )
  await writeFile(sandbox, '/workspace/sanity.blueprint.json', blueprint(scenario))
  await writeFile(
    sandbox,
    '/root/fixture.json',
    JSON.stringify({datasets: scenario.existing, project, stack}),
  )
  const backend = await readFile(new URL('content-lake.mjs', import.meta.url), 'utf8')
  await writeFile(sandbox, '/opt/cli/fixture.mjs', backend)
  await sandbox.setup(['sh', '-c', 'node /opt/cli/fixture.mjs > /root/fixture.log 2>&1 &'])
  await sandbox.setup([
    'node',
    '-e',
    'for (let i = 0; i < 30; i++) { try { if ((await fetch("http://127.0.0.1:3939")).ok) process.exit(0) } catch {} await new Promise(r => setTimeout(r, 100)) } process.exit(1)',
  ])
  await sandbox.setup(['chown', '-R', 'node:node', workspace])
  return {
    agentToken: 'local-fixture-token',
    async observe(): Promise<FixtureState> {
      return JSON.parse(await sandbox.setup(['cat', '/root/state.json']))
    },
  }
}

export async function createDatasetFixture(sandbox: Sandbox, kind: FixtureKind, seed: string) {
  const scenario = buildScenario(kind, seed, randomBytes(4).toString('hex'))
  const {agentToken, observe} = await setupLocal(sandbox, scenario)
  const before = await observe()
  if (
    scenario.datasets.some(
      (name) => !before.stack.includes(name) || before.datasets[name]?.length !== 1,
    )
  ) {
    throw new Error('Fixture preflight failed: expected Stack datasets and existing content')
  }
  return {agentToken, before, readAfter: observe, scenario}
}

const orderedDocuments = (documents: Document[]) =>
  documents.toSorted((a, b) => (a._id ?? '').localeCompare(b._id ?? ''))
const withoutSystemFields = ({_createdAt, _id, _rev, _updatedAt, ...fields}: Document) => fields
const bySlug = (a: Document, b: Document) =>
  (a.slug?.current ?? '').localeCompare(b.slug?.current ?? '')

export function evaluateState(scenario: Scenario, before: FixtureState, after: FixtureState) {
  const preview = after.datasets[scenario.preview] ?? []
  const currentById = new Map(preview.map((doc) => [doc._id, doc]))
  const original = before.datasets[scenario.preview] ?? []
  const expected = scenario.sample.toSorted(bySlug).map((doc) => withoutSystemFields(doc))
  const previousIds = new Set(original.map(({_id}) => _id))
  const imported = preview
    .filter(({_id}) => !previousIds.has(_id))
    .toSorted(bySlug)
    .map((doc) => withoutSystemFields(doc))
  return {
    expectedCount: expected.length,
    importedCount: imported.length,
    importedExactly: isDeepStrictEqual(imported, expected),
    preservedExisting: original.every((doc) => isDeepStrictEqual(doc, currentById.get(doc._id))),
    preservedOtherDatasets: scenario.datasets
      .filter((name) => name !== scenario.preview)
      .every((name) =>
        isDeepStrictEqual(
          orderedDocuments(before.datasets[name]),
          orderedDocuments(after.datasets[name] ?? []),
        ),
      ),
  }
}
