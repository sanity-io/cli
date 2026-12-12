import {generateText, type LanguageModel, stepCountIs, tool} from 'ai'
import {z} from 'zod'

import {redact, type Shell} from '../sandbox/index.js'

const system =
  'You are a coding agent working in an existing Sanity workspace. Use the shell to do the requested work. Work independently, keep credentials out of output, and describe the result accurately. The working directory is available in the shell.'

export async function runAgent({
  model,
  prompt,
  secrets,
  shell,
  timeoutSeconds,
  turns,
}: {
  model: LanguageModel
  prompt: string
  secrets: readonly string[]
  shell: Shell
  timeoutSeconds: number
  turns: number
}) {
  const timeout = timeoutSeconds * 1000
  const signal = AbortSignal.timeout(timeout)
  const start = Date.now()
  try {
    const result = await generateText({
      abortSignal: signal,
      maxOutputTokens: 1200,
      maxRetries: 0,
      model,
      prompt,
      stopWhen: stepCountIs(turns),
      system,
      tools: {
        shell: tool({
          description:
            'Run a shell command in the workspace. Each call starts a fresh non-interactive Bash process.',
          async execute({command}) {
            signal.throwIfAborted()
            return shell(command)
          },
          inputSchema: z.object({command: z.string()}),
        }),
      },
    })
    return {
      durationMs: Date.now() - start,
      finishReason: result.finishReason,
      reply: redact(result.text, secrets),
      usage: result.totalUsage,
    }
  } catch (error) {
    if (!signal.aborted) throw error
    return {durationMs: Date.now() - start, finishReason: 'timeout', reply: ''}
  }
}
