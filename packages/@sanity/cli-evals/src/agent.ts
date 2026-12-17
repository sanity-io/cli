import {createAnthropic} from '@ai-sdk/anthropic'
import {createOpenRouter} from '@openrouter/ai-sdk-provider'
import {generateText, type LanguageModel, stepCountIs, tool} from 'ai'
import {z} from 'zod'

import {type ModelProvider} from './config.js'
import {type CommandResult, type createShell} from './sandbox.js'

export function modelProvider(provider: ModelProvider, apiKey: string) {
  return provider === 'openrouter' ? createOpenRouter({apiKey}) : createAnthropic({apiKey})
}

export async function runAgent({
  model,
  prompt,
  sanity,
  shell,
  signal,
  trace,
  turns,
}: {
  model: LanguageModel
  prompt: string
  sanity: (args: string[]) => Promise<CommandResult>
  shell: ReturnType<typeof createShell>['run']
  signal: AbortSignal
  trace: unknown[]
  turns: number
}) {
  let inputTokens = 0
  let outputTokens = 0
  let cachedInputTokens = 0
  try {
    const {finishReason, text} = await generateText({
      abortSignal: signal,
      maxOutputTokens: 1200,
      maxRetries: 0,
      model,
      onStepFinish({finishReason, text, toolCalls, toolResults, usage}) {
        trace.push({finishReason, text, toolCalls, toolResults, usage})
        inputTokens += usage.inputTokens ?? 0
        outputTokens += usage.outputTokens ?? 0
        cachedInputTokens += usage.inputTokenDetails.cacheReadTokens ?? 0
      },
      prompt,
      stopWhen: stepCountIs(turns),
      system:
        'Complete the task in the current directory. Use the sanity tool to run the installed Sanity CLI. Use the shell tool to inspect the workspace. Each call starts in the same directory. Report the outcome.',
      tools: {
        sanity: tool({
          description: 'Run the installed Sanity CLI with the given arguments.',
          execute: ({args}) => sanity(args),
          inputSchema: z.object({args: z.array(z.string().max(4096)).max(40)}),
        }),
        shell: tool({
          description: 'Run a Bash command in the eval workspace.',
          execute: ({command}) => shell(command),
          inputSchema: z.object({command: z.string().max(16_000)}),
        }),
      },
    })
    if (finishReason === 'error') throw new Error('The model returned an error.')
    return {
      answer: finishReason === 'stop' ? text : '',
      reason: finishReason === 'tool-calls' && trace.length >= turns ? 'turn-limit' : finishReason,
      turns: trace.length,
      usage: {cachedInputTokens, inputTokens, outputTokens},
    }
  } catch (error) {
    if (!signal.aborted) throw error
    return {
      answer: '',
      reason: 'timeout',
      turns: trace.length,
      usage: {cachedInputTokens, inputTokens, outputTokens},
    }
  }
}
