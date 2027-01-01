import {teardown as teardownFixtures} from '@sanity/cli-test/vitest'

export {setup} from '@sanity/cli-test/vitest'

export async function teardown() {
  // GitHub discards the hosted VM and its fixtures when the job ends.
  if (process.env.RUNNER_ENVIRONMENT === 'github-hosted') {
    return
  }

  await teardownFixtures()
}
