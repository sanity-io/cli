import {teardown as teardownFixtures} from '@sanity/cli-test/vitest'

export {setup} from '@sanity/cli-test/vitest'

export async function teardown() {
  // GitHub discards the hosted VM when the job ends. Deleting fixture dependencies is slow on Windows.
  if (process.platform === 'win32' && process.env.RUNNER_ENVIRONMENT === 'github-hosted') {
    return
  }

  await teardownFixtures()
}
