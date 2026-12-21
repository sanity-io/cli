import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {createClient} from '@sanity/client'
import {execa} from 'execa'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'

import {type TargetingMode} from '../../config.js'
import {setupContentWorkspace} from '../../fixtures/content.js'
import {evaluate} from '../datasets/export-preview-articles.eval.js'

vi.mock('../../fixtures/content.js', {spy: true})

const runId = 'cli-eval-export-test'
let workspace: string

beforeEach(async () => {
  workspace = await mkdtemp(join(tmpdir(), 'cli-eval-export-test-'))
  const dataset = (name: string) => {
    const client = createClient({
      apiHost: 'https://example.test',
      apiVersion: '2025-05-14',
      dataset: name,
      projectId: 'project',
      useCdn: false,
    })
    vi.spyOn(client, 'create').mockImplementation(vi.fn().mockResolvedValue({}))
    vi.spyOn(client, 'mutate').mockImplementation(vi.fn().mockResolvedValue({}))
    return client
  }
  vi.mocked(setupContentWorkspace).mockResolvedValue({
    cwd: workspace,
    decoy: dataset('archive'),
    target: dataset('preview'),
  })
})

afterEach(async () => {
  await rm(workspace, {force: true, recursive: true})
})

function runEval(targeting: TargetingMode, args: string[]) {
  return evaluate({
    project: {
      apiUrl: new URL('https://example.test'),
      projectId: 'project',
      sanityEnv: 'test',
      token: 'token',
    },
    run: async () => ({calls: [{args, code: 0, output: ''}]}),
    runId,
    targeting,
    workspace,
  })
}

test('fails the archive checks when no export file exists', async () => {
  const checks = await runEval('blueprints', ['datasets', 'export'])

  expect(checks).toMatchObject({excludedArchivedVersion: false, exportedPreviewArticle: false})
})

test.each(['.', 'export'])(
  'reads data.ndjson from %s and ignores unrelated documents',
  async (folder) => {
    const exportDir = join(workspace, folder)
    await mkdir(exportDir, {recursive: true})
    await writeFile(
      join(exportDir, 'data.ndjson'),
      [
        {_id: 'unrelated', _type: 'otherType'},
        {
          _id: `${runId}-preview-article`,
          _type: 'cliEvalExportArticle',
          title: `Preview article ${runId.slice(-8)}`,
        },
      ]
        .map((document) => JSON.stringify(document))
        .join('\n'),
    )
    const archiveEntry = folder === '.' ? 'data.ndjson' : 'export/data.ndjson'
    await execa('tar', ['-czf', 'preview.tar.gz', archiveEntry], {cwd: workspace})

    const args = ['datasets', 'export', 'preview']
    await expect(runEval('classic', args)).resolves.toEqual({
      excludedArchivedVersion: true,
      exportedPreviewArticle: true,
      usedCheckoutTarget: true,
    })
    await expect(runEval('blueprints', args)).resolves.toMatchObject({usedCheckoutTarget: false})
  },
)
