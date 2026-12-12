import {type SelectedCase} from '../evals/index.js'
import {redact} from '../sandbox/index.js'
import {type AttemptRunner, errorMessage, failedChecks} from './attempt.js'

export async function runSmoke({
  cases,
  runAttempt,
  secrets,
  seed,
  trials,
}: {
  cases: SelectedCase[]
  runAttempt: AttemptRunner
  secrets: readonly string[]
  seed: string
  trials: number
}) {
  const smoke = {errors: 0, failed: 0, passed: 0}
  for (const selection of cases) {
    const label = `${selection.suite.name}/${selection.name}`
    for (let trial = 1; trial <= trials; trial++) {
      try {
        const {verification} = await runAttempt(
          selection,
          {seed: `${seed}:${trial}`, trial},
          async (fixture, shell) => {
            if (!fixture.smoke) throw new Error('This case has no scripted smoke workflow.')
            await fixture.smoke(shell)
          },
        )
        const failures = failedChecks(verification.checks)
        if (failures.length > 0) {
          smoke.failed++
          console.error(`${label} #${trial}: failed checks: ${failures.join(', ')}`)
        } else {
          smoke.passed++
          console.log(`${label} #${trial}: passed`)
        }
      } catch (error) {
        smoke.errors++
        console.error(`${label} #${trial}: ${redact(errorMessage(error), secrets)}`)
      }
    }
  }
  return smoke
}
