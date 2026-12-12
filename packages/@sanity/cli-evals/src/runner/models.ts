import {createAnthropic} from '@ai-sdk/anthropic'
import {createOpenRouter} from '@openrouter/ai-sdk-provider'
import {
  clearSuites,
  defineAgent,
  describe,
  expect,
  it,
  resolveConfig,
  run,
} from '@sanity/agent-evals'
import {wrapLanguageModel} from 'ai'

import {type ModelProvider} from '../config.js'
import {type SelectedCase} from '../evals/index.js'
import {type Shell} from '../sandbox/index.js'
import {runAgent} from './agent.js'
import {type AttemptRunner, type createResultWriter, failedChecks} from './attempt.js'

declare module '@sanity/agent-evals' {
  interface ContextRegistry {
    context: {shell: Shell}
  }
}

export async function runModels({
  apiKey,
  cases,
  config,
  runAttempt,
  secrets,
  writeResult,
  writeSummary,
}: {
  apiKey: string
  cases: SelectedCase[]
  config: {
    judge: string
    maxCalls: number
    models: string[]
    provider: ModelProvider
    seed: string
    timeoutSeconds: number
    trials: number
    turns: number
  }
  runAttempt: AttemptRunner
  secrets: readonly string[]
  writeResult: ReturnType<typeof createResultWriter>
  writeSummary: (stats: object) => Promise<void>
}) {
  let modelCalls = 0
  const usage: Record<string, {input: number; output: number}> = {}
  const provider =
    config.provider === 'openrouter' ? createOpenRouter({apiKey}) : createAnthropic({apiKey})
  const boundedModel = (id: string) =>
    wrapLanguageModel({
      middleware: {
        specificationVersion: 'v3',
        async transformParams({params}) {
          const requestTimeout = AbortSignal.timeout(60_000)
          return {
            ...params,
            abortSignal: params.abortSignal
              ? AbortSignal.any([params.abortSignal, requestTimeout])
              : requestTimeout,
            maxOutputTokens: Math.min(params.maxOutputTokens ?? 1000, 1200),
          }
        },
        async wrapGenerate({doGenerate}) {
          if (modelCalls >= config.maxCalls) throw new Error('Run reached its model-call limit')
          modelCalls++
          const result = await doGenerate()
          const totals = (usage[id] ??= {input: 0, output: 0})
          totals.input += result.usage.inputTokens.total ?? 0
          totals.output += result.usage.outputTokens.total ?? 0
          return result
        },
      },
      model: provider(id),
    })

  const models = []
  try {
    for (const model of config.models) {
      clearSuites()
      const agentModel = boundedModel(model)
      let verified = 0
      const shellAgent = defineAgent('shell', () => ({
        async run(prompt, options) {
          if (!options?.context) throw new Error('Expected a shell for the attempt')
          const result = await runAgent({
            model: agentModel,
            prompt,
            secrets,
            shell: options.context.shell,
            timeoutSeconds: config.timeoutSeconds,
            turns: config.turns,
          })
          return {duration: result.durationMs, metadata: result, text: result.reply}
        },
      }))
      for (const suite of new Set(cases.map((selection) => selection.suite))) {
        describe(suite.name, () => {
          for (const selection of cases.filter((item) => item.suite === suite)) {
            let attempt = 0
            it(selection.name, async ({agent}) => {
              const trial = ++attempt
              if (modelCalls >= config.maxCalls) throw new Error('Run reached its model-call limit')
              const {commands, result, verification} = await runAttempt(
                selection,
                {model, seed: `${config.seed}:${trial}`, trial},
                (fixture, shell) => agent.prompt(fixture.prompt, {context: {shell}}),
              )
              const failures = failedChecks(verification.checks)
              if (failures.length === 0) verified++
              expect(failures).toEqual([])
              await expect(
                JSON.stringify({
                  finishReason: result.metadata?.finishReason,
                  reply: result.text,
                  shellCommands: commands.map(({code, command}) => ({
                    code,
                    command: command.slice(0, 1000),
                  })),
                  verification,
                }),
              ).toSatisfy(selection.definition.rubric)
            })
          }
        })
      }
      const result = await run({
        config: resolveConfig({
          agents: [shellAgent],
          client: () => null,
          concurrency: 1,
          defaultAgent: 'shell',
          judge: {cache: false, model: boundedModel(config.judge)},
          reporters: 'silent',
          timeout: (config.timeoutSeconds + 360) * 1000,
          trialCount: config.trials,
        }),
      })
      await writeResult(`${encodeURIComponent(model)}-results.json`, result)
      const statuses = result.suites.flatMap(({tests}) =>
        tests.flatMap((test) => test.trials?.map(({status}) => status) ?? [test.status]),
      )
      const scored = statuses.filter((status) => status === 'passed' || status === 'failed').length
      const summary = {
        errors: statuses.filter((status) => status === 'error').length,
        model,
        passed: statuses.filter((status) => status === 'passed').length,
        scored,
        skipped: statuses.filter((status) => status === 'skipped').length,
        verified,
      }
      models.push(summary)
      console.log(
        `${model}: ${summary.passed}/${scored} scored attempts passed, ${verified} verified, ${summary.errors} errors`,
      )
    }
    return models.some(({errors, scored}) => scored === 0 || errors > 0) ? 1 : 0
  } finally {
    clearSuites()
    await writeSummary({
      maxCalls: config.maxCalls,
      modelCalls,
      models,
      usage,
    })
  }
}
