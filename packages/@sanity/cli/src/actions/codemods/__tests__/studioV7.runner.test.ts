import {mkdtempSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {run} from 'jscodeshift/src/Runner.js'
import {expect, test} from 'vitest'

const transform = path.resolve(import.meta.dirname, '../../../../codemods/studioV7.ts')

// `sanity codemod` runs the transform through jscodeshift's own `@babel/register`, which loads the
// sibling modules and the JSON data as CommonJS. This catches an import that only vite resolves.
test(
  'loads the studio-v7 transform and its modules through jscodeshift',
  {timeout: 30_000},
  async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'studio-v7-runner-'))
    const file = path.join(dir, 'sanity.config.ts')
    writeFileSync(file, `import {defineConfig} from 'sanity'\n\nexport default defineConfig({})\n`)

    const result = await run(transform, [file], {
      babel: true,
      extensions: 'ts',
      reportPath: path.join(dir, 'report.jsonl'),
      silent: true,
      verbose: 0,
    })

    expect(result).toMatchObject({error: 0, skip: 1})
  },
)

test('skips generated declarations with an unrelated Unicode line separator', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'studio-v7-runner-'))
  const file = path.join(dir, 'generated.d.ts')
  writeFileSync(file, 'export declare const translation = "\u2028";\n')

  const result = await run(transform, [file], {
    babel: true,
    extensions: 'ts',
    reportPath: path.join(dir, 'report.jsonl'),
    silent: true,
    verbose: 0,
  })

  expect(result).toMatchObject({error: 0, skip: 1})
})
