import {parseEnv} from 'node:util'

import {type Output} from '@sanity/cli-core'
import {describe, expect, it, vi} from 'vitest'

import {parseAndUpdateEnvVars} from '../env/parseAndUpdateEnvVars.js'

describe('parseAndUpdateEnvVars', () => {
  it.each(['old', 'port'])('replaces an exported dataset with value "%s"', (dataset) => {
    const log = vi.fn()
    const updatedEnv = parseAndUpdateEnvVars({
      envVars: {NEXT_PUBLIC_SANITY_DATASET: 'production'},
      fileContents: `# export NEXT_PUBLIC_SANITY_DATASET="keep"
export NEXT_PUBLIC_SANITY_DATASET="${dataset}"
`,
      log: true,
      output: {log} as unknown as Output,
    })

    expect(log).toHaveBeenCalledWith('Found existing NEXT_PUBLIC_SANITY_DATASET, replacing value.')
    expect(parseEnv(updatedEnv).NEXT_PUBLIC_SANITY_DATASET).toBe('production')
    expect(updatedEnv).toBe(`# export NEXT_PUBLIC_SANITY_DATASET="keep"
export NEXT_PUBLIC_SANITY_DATASET="production"
`)
  })
})
