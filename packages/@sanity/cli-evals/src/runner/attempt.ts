import {mkdir, writeFile} from 'node:fs/promises'
import {dirname, join} from 'node:path'

import {type EvalFixture, type SelectedCase} from '../evals/index.js'
import {redact, type Shell, startSandbox} from '../sandbox/index.js'

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

export function createResultWriter(output: string, secrets: readonly string[]) {
  return async (file: string, value: unknown) => {
    const path = join(output, file)
    await mkdir(dirname(path), {recursive: true})
    await writeFile(path, redact(JSON.stringify(value, null, 2), secrets) + '\n')
  }
}

export function createAttemptRunner({
  blueprints,
  image,
  secrets,
  timeoutSeconds,
  writeResult,
}: {
  blueprints?: boolean
  image: string
  secrets: readonly string[]
  timeoutSeconds: number
  writeResult: ReturnType<typeof createResultWriter>
}) {
  return async function runAttempt<Result>(
    {definition, name, suite}: SelectedCase,
    {model, seed, trial}: {model?: string; seed: string; trial: number},
    exercise: (fixture: EvalFixture, shell: Shell) => Promise<Result>,
  ) {
    const commands: Array<Awaited<ReturnType<Shell>> & {command: string}> = []
    const enabled = blueprints ?? suite.blueprints ?? false
    const trace = {
      blueprints: enabled,
      case: name,
      commands,
      model,
      seed,
      suite: suite.name,
      trial,
    }
    const file = join(encodeURIComponent(model ?? 'smoke'), suite.name, name, `${trial}.json`)
    let sandbox: Awaited<ReturnType<typeof startSandbox>> | undefined
    const details: {
      cleanupError?: string
      prompt?: string
      result?: Result
      verification?: Awaited<ReturnType<EvalFixture['verify']>>
    } = {}
    let failure: string | undefined
    async function perform() {
      const activeSandbox = await startSandbox(image, secrets, enabled, suite.sandbox)
      sandbox = activeSandbox
      const fixture = await definition.prepare({blueprints: enabled, sandbox: activeSandbox, seed})
      details.prompt = fixture.prompt
      const deadline = performance.now() + timeoutSeconds * 1000
      const shell: Shell = async (command) => {
        const entry = {code: null, command: redact(command, secrets), stderr: '', stdout: ''}
        commands.push(entry)
        const result = await activeSandbox.run(command, fixture.token, fixture.cwd, deadline)
        Object.assign(entry, result)
        return result
      }
      const result = await exercise(fixture, shell)
      details.result = result
      const verification = await fixture.verify()
      details.verification = verification
      return {...trace, prompt: fixture.prompt, result, verification}
    }

    try {
      return await perform()
        .catch((error: unknown) => {
          failure = redact(errorMessage(error), secrets)
          throw new Error(failure, {cause: error})
        })
        .finally(async () => {
          try {
            await sandbox?.dispose()
          } catch (error) {
            details.cleanupError = redact(errorMessage(error), secrets)
            if (failure === undefined) throw new Error(details.cleanupError, {cause: error})
          }
        })
    } finally {
      await writeResult(file, {...trace, ...details, error: failure})
    }
  }
}

export type AttemptRunner = ReturnType<typeof createAttemptRunner>

export function failedChecks(checks: Record<string, boolean>) {
  const names = Object.keys(checks)
  if (names.length === 0) throw new Error('The fixture did not provide any verification checks.')
  return names.filter((name) => !checks[name])
}
