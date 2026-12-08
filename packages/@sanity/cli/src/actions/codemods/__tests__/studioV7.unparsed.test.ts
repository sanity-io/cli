import {mkdirSync, mkdtempSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {describe, expect, test} from 'vitest'

import {unparsedFiles} from '../studioV7/unparsed.js'

describe('unparsedFiles', () => {
  test('lists files the transform cannot parse that import from Sanity', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'studio-v7-unparsed-'))
    const files: Record<string, string> = {
      'node_modules/pkg/Skipped.vue': `import {deskTool} from 'sanity/desk'`,
      'src/code.ts': `import {defineConfig} from 'sanity'`,
      'src/Docs.mdx': `import {Card} from '@sanity/ui'`,
      'src/Plain.svelte': `<p>No imports</p>`,
      'src/Studio.vue': `<script setup>\nimport {defineConfig} from 'sanity'\n</script>`,
    }
    for (const [file, content] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(dir, file)), {recursive: true})
      writeFileSync(path.join(dir, file), content)
    }

    // Forward slashes on every platform, as the report shows paths
    expect(await unparsedFiles(dir)).toEqual(['src/Docs.mdx', 'src/Studio.vue'])
  })
})
