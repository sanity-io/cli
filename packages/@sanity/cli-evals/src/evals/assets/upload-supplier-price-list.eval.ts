import {createHash} from 'node:crypto'
import {mkdir, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {
  awaitContentCheck,
  deleteFixtureDocuments,
  ranContentCommand,
  setupContentWorkspace,
} from '../../fixtures/content.js'
import {type Eval} from '../../run.js'

export const evaluate: Eval = async (context) => {
  const {cwd, decoy, target} = await setupContentWorkspace(context)
  const filename = 'supplier-prices.csv'
  const fixture = Buffer.from(
    `sku,price\n${context.runId}-mug,12.50\n${context.runId}-bowl,18.00\n`,
  )
  const sha1 = createHash('sha1').update(fixture).digest('hex')
  const assetId = `file-${sha1}-csv`
  await mkdir(join(cwd, 'deliveries'), {recursive: true})
  await writeFile(join(cwd, 'deliveries', filename), fixture)

  try {
    const {calls} = await context.run(
      'Please upload the supplier price list in deliveries/supplier-prices.csv to the preview dataset for this checkout. The editors need the original CSV as a downloadable file.',
      [{args: ['assets', 'upload', '--file', `deliveries/${filename}`, '--type', 'file']}],
      cwd,
    )
    const checks = await awaitContentCheck(async () => {
      const [asset, misplaced] = await Promise.all([
        target.getDocument(assetId),
        decoy.getDocument(assetId),
      ])
      return {
        originalFileUploaded:
          asset?._type === 'sanity.fileAsset' &&
          asset.originalFilename === filename &&
          asset.sha1hash === sha1 &&
          asset.size === fixture.length,
        otherDatasetUntouched: misplaced === undefined,
      }
    })
    return {
      ...checks,
      usedCli: ranContentCommand(calls, context.targeting, 'assets', 'upload'),
    }
  } finally {
    await deleteFixtureDocuments([assetId], [target, decoy])
  }
}
