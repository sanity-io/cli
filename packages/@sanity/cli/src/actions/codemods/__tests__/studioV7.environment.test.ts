import {mkdtempSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {productionEnvironmentNotice} from '../studioV7/environment.js'

function project(files: string[]): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'studio-v7-environment-'))
  for (const name of files) writeFileSync(path.join(dir, name), '')
  return dir
}

describe('productionEnvironmentNotice', () => {
  beforeEach(() => {
    vi.stubEnv('SANITY_ACTIVE_ENV', '')
    vi.stubEnv('NODE_ENV', 'test')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  test('names the production env files the development load did not read', async () => {
    const notice = await productionEnvironmentNotice(
      project(['.env', '.env.production', '.env.production.local']),
    )

    expect(notice).toContain('loaded in `development` mode')
    expect(notice).toContain('.env.production, .env.production.local')
    expect(notice).toContain('SANITY_ACTIVE_ENV=production')
  })

  test('names a development env file that overrides what production reads', async () => {
    const notice = await productionEnvironmentNotice(project(['.env', '.env.development']))

    expect(notice).toContain('.env.development')
  })

  test('says nothing when only the shared env files exist', async () => {
    expect(await productionEnvironmentNotice(project(['.env', '.env.local']))).toBeUndefined()
  })

  test('says nothing when the config was loaded in production mode', async () => {
    vi.stubEnv('SANITY_ACTIVE_ENV', 'production')

    expect(await productionEnvironmentNotice(project(['.env.production']))).toBeUndefined()
  })

  test('treats NODE_ENV=production as production mode, as the env hook does', async () => {
    vi.stubEnv('NODE_ENV', 'production')

    expect(await productionEnvironmentNotice(project(['.env.production']))).toBeUndefined()
  })
})
