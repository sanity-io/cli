import {mkdtemp, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {beforeEach, expect, onTestFinished, test, vi} from 'vitest'

import {assertDatasetDeletionAllowed} from '../blueprintDeletion.js'

const {getCheckoutBlueprint, getCheckoutManifest, getDeployedStack, getProjectById} = vi.hoisted(
  () => ({
    getCheckoutBlueprint: vi.fn(),
    getCheckoutManifest: vi.fn(),
    getDeployedStack: vi.fn(),
    getProjectById: vi.fn(),
  }),
)

vi.mock('../../../util/checkoutBlueprint.js', () => ({getCheckoutBlueprint, getCheckoutManifest}))
vi.mock('../../../services/blueprints.js', () => ({getDeployedStack}))
vi.mock('../../../services/projects.js', () => ({getProjectById}))

const datasetType = 'sanity.project.dataset'
const projectLink = {scopeId: 'project-one', scopeType: 'project', stackId: 'ST-project'}
const organizationLink = {...projectLink, scopeId: 'org-a', scopeType: 'organization'}

beforeEach(() => {
  vi.resetAllMocks()
  getCheckoutBlueprint.mockReturnValue(projectLink)
  getDeployedStack.mockResolvedValue({name: 'Deployment', resources: []})
})

test('matches the deployed dataset by resource type and concrete ID', async () => {
  getDeployedStack.mockResolvedValue({
    name: 'Deployment',
    resources: [
      {externalId: 'project-two:production', type: datasetType},
      {externalId: 'project-one:production', type: 'sanity.project.webhook'},
      {externalId: 'project-one:production', name: 'logical-name', type: datasetType},
    ],
  })

  await expect(assertDatasetDeletionAllowed('project-one', 'production')).rejects.toMatchObject({
    message: expect.stringContaining('Blueprint Stack "Deployment" manages dataset "production"'),
    oclif: {exit: 2},
  })
  expect(getCheckoutManifest).not.toHaveBeenCalled()
  await expect(assertDatasetDeletionAllowed('project-one', 'logical-name')).resolves.toBeUndefined()
})

test('checks an organization Stack for a target in that organization', async () => {
  getCheckoutBlueprint.mockReturnValue(organizationLink)
  getProjectById.mockResolvedValue({organizationId: 'org-a'})
  getDeployedStack.mockResolvedValue({
    name: 'Org deployment',
    resources: [{externalId: 'project-one:production', type: datasetType}],
  })

  await expect(assertDatasetDeletionAllowed('project-one', 'production')).rejects.toThrow(
    'Blueprint Stack "Org deployment" manages dataset "production"',
  )
  expect(getProjectById).toHaveBeenCalledExactlyOnceWith('project-one')
  expect(getDeployedStack).toHaveBeenCalledExactlyOnceWith(organizationLink)
})

test('skips Stack reads for an unrelated project, organization, or missing link', async () => {
  await expect(assertDatasetDeletionAllowed('project-two', 'production')).resolves.toBeUndefined()

  getCheckoutBlueprint.mockReturnValue(organizationLink)
  getProjectById.mockResolvedValue({organizationId: 'org-b'})
  await expect(assertDatasetDeletionAllowed('project-two', 'production')).resolves.toBeUndefined()

  getCheckoutBlueprint.mockReturnValue(undefined)
  await expect(assertDatasetDeletionAllowed('project-two', 'production')).resolves.toBeUndefined()
  expect(getDeployedStack).not.toHaveBeenCalled()
})

test('fails closed when the linked Stack is unavailable', async () => {
  getDeployedStack.mockRejectedValue(new Error('Forbidden'))

  await expect(assertDatasetDeletionAllowed('project-one', 'production')).rejects.toMatchObject({
    message: expect.stringContaining('Could not check Blueprint ownership of dataset "production"'),
    oclif: {exit: 1},
  })
})

test('checks concrete pending declarations and their ownership actions', async () => {
  const root = await mkdtemp(join(tmpdir(), 'blueprint-dataset-delete-'))
  onTestFinished(() => rm(root, {force: true, recursive: true}))
  const path = join(root, 'blueprint.json')
  getCheckoutManifest.mockReturnValue(path)
  await writeFile(
    path,
    JSON.stringify({
      resources: [
        {datasetName: '$.values.live', name: 'main', type: datasetType},
        {
          datasetName: 'detached',
          lifecycle: {ownershipAction: {type: 'detach'}},
          name: 'detached',
          type: datasetType,
        },
        {
          datasetName: 'reference',
          lifecycle: {ownershipAction: {name: 'shared', stack: 'other', type: 'reference'}},
          name: 'reference',
          type: datasetType,
        },
        {
          lifecycle: {ownershipAction: {id: 'attached', projectId: 'project-one', type: 'attach'}},
          name: 'attachment',
          type: datasetType,
        },
        {datasetName: 'other', name: 'elsewhere', project: 'project-two', type: datasetType},
      ],
      values: {live: 'production'},
    }),
  )

  for (const dataset of ['production', 'attached']) {
    await expect(assertDatasetDeletionAllowed('project-one', dataset)).rejects.toThrow(
      `The local Blueprint declares dataset "${dataset}"`,
    )
  }
  for (const dataset of ['main', 'detached', 'reference', 'other']) {
    await expect(assertDatasetDeletionAllowed('project-one', dataset)).resolves.toBeUndefined()
  }
})

test('uses an organization Stack default project for a pending declaration', async () => {
  const root = await mkdtemp(join(tmpdir(), 'blueprint-default-delete-'))
  onTestFinished(() => rm(root, {force: true, recursive: true}))
  const path = join(root, 'blueprint.json')
  await writeFile(
    path,
    JSON.stringify({resources: [{datasetName: 'preview', name: 'site', type: datasetType}]}),
  )

  getCheckoutBlueprint.mockReturnValue(organizationLink)
  getCheckoutManifest.mockReturnValue(path)
  getProjectById.mockResolvedValue({organizationId: 'org-a'})
  getDeployedStack.mockResolvedValue({defaultProjectId: 'project-one', resources: []})

  await expect(assertDatasetDeletionAllowed('project-one', 'preview')).rejects.toThrow(
    'The local Blueprint declares dataset "preview"',
  )
  await expect(assertDatasetDeletionAllowed('project-two', 'preview')).resolves.toBeUndefined()
})

test('stops deletion when the linked manifest cannot be loaded', async () => {
  getCheckoutManifest.mockReturnValue(join(tmpdir(), 'missing-blueprint.json'))

  await expect(assertDatasetDeletionAllowed('project-one', 'production')).rejects.toMatchObject({
    message: expect.stringContaining('Check the local Stack link, manifest, and Stack access'),
    oclif: {exit: 1},
  })
})
