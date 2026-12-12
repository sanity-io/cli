import {mkdtempSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {setup as setupFixtures, teardown as teardownFixtures} from '@sanity/cli-test/vitest'
import {type TestProject} from 'vitest/node'

import {packCliWorkspace} from '../../../scripts/pack-cli.js'
import {findBinaryPath, installFromTarball} from './helpers/installCli.js'

let cleanupDir: string | undefined

export async function setup(project: TestProject): Promise<void> {
  try {
    await setupCli()
    await setupFixtures(project)
  } catch (error) {
    cleanupPackedCli()
    throw error
  }
}

async function setupCli(): Promise<void> {
  // Load .env file into process.env so tests can read SANITY_E2E_* vars.
  // Existing env vars take precedence (CI sets them directly).
  try {
    process.loadEnvFile()
  } catch {
    // Ignore if .env is missing
  }
  // If E2E_BINARY_PATH is already set (e.g., npm registry mode from CI),
  // skip pack and use the provided binary.
  if (process.env.E2E_BINARY_PATH) {
    console.log(`Using pre-set E2E_BINARY_PATH: ${process.env.E2E_BINARY_PATH}`)
    if (process.env.E2E_CREATE_SANITY_BINARY_PATH) {
      console.log(
        `Using pre-set E2E_CREATE_SANITY_BINARY_PATH: ${process.env.E2E_CREATE_SANITY_BINARY_PATH}`,
      )
    }
  } else {
    const tmpDir = mkdtempSync(join(tmpdir(), 'cli-e2e-'))
    cleanupDir = tmpDir

    const tarballPaths = packCliWorkspace(tmpDir)

    console.log(`Installing tarballs into ${tmpDir}...`)
    const binaryPath = await installFromTarball(tarballPaths, tmpDir, 'sanity')

    process.env.E2E_BINARY_PATH = binaryPath
    console.log(`E2E_BINARY_PATH set to ${binaryPath}`)

    const createSanityBinaryPath = findBinaryPath(tmpDir, 'create-sanity')
    process.env.E2E_CREATE_SANITY_BINARY_PATH = createSanityBinaryPath
    console.log(`E2E_CREATE_SANITY_BINARY_PATH set to ${createSanityBinaryPath}`)
  }
}

export async function teardown(): Promise<void> {
  try {
    await teardownFixtures()
  } finally {
    cleanupPackedCli()
  }
}

function cleanupPackedCli(): void {
  if (cleanupDir) {
    rmSync(cleanupDir, {force: true, recursive: true})
    cleanupDir = undefined
  }
}
