import {parseArgs} from 'node:util'

import {z} from 'zod'

const defaultTurns = '10'

export const help = `Usage: pnpm test:evals --packages DIR --output DIR [options]

  --list                  List suite and case names without running them
  --suite NAME            Run one suite (default: all suites)
  --case NAME             Run one exact case name
  --smoke                 Run scripted CLI workflows without an API key
  --provider NAME         Use anthropic (default) or openrouter with SANITY_CLI_EVALS_API_KEY
  --[no-]blueprints       Override the suite's default CLI mode
  --seed SEED             Fixture seed (default: pilot)
  --trials N              Attempts per case and model (default: 1)
  --models ID[,ID...]      Agent model IDs for the selected provider
  --judge ID              Judge model ID for the selected provider
  --max-calls N           Model calls across the run, including judging (default: 36)
  --timeout-seconds N     Agent or smoke deadline per attempt (default: 180)
  --turns N               Maximum agent steps per attempt (default: ${defaultTurns})
`

const name = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,79}$/)
const providerSchema = z.enum(['anthropic', 'openrouter'])
export type ModelProvider = z.infer<typeof providerSchema>

const providers = {
  anthropic: {
    judge: 'claude-sonnet-5-5',
    keyVariable: 'ANTHROPIC_API_KEY',
    model: 'claude-haiku-5-5',
    modelId: name,
  },
  openrouter: {
    judge: 'anthropic/claude-sonnet-5.5',
    keyVariable: 'OPENROUTER_API_KEY',
    model: 'anthropic/claude-haiku-5.5',
    modelId: z
      .string()
      .max(160)
      .regex(/^~?[a-zA-Z0-9][\w.-]*\/[a-zA-Z0-9][\w.-]*(?::[a-zA-Z0-9][\w.-]*)?$/),
  },
}

export function readModelApiKey(provider: ModelProvider) {
  const {keyVariable} = providers[provider]
  const key = process.env.SANITY_CLI_EVALS_API_KEY?.trim() || process.env[keyVariable]?.trim()
  if (key) return key
  throw new Error(
    `Set SANITY_CLI_EVALS_API_KEY or ${keyVariable} with a key for ${provider}, or pass --smoke.`,
  )
}

export function readOptions(args = process.argv.slice(2)) {
  return parseArgs({
    allowNegative: true,
    args,
    options: {
      blueprints: {type: 'boolean'},
      case: {type: 'string'},
      help: {short: 'h', type: 'boolean'},
      judge: {type: 'string'},
      list: {type: 'boolean'},
      'max-calls': {default: '36', type: 'string'},
      models: {type: 'string'},
      output: {type: 'string'},
      packages: {type: 'string'},
      provider: {default: 'anthropic', type: 'string'},
      seed: {default: 'pilot', type: 'string'},
      smoke: {default: false, type: 'boolean'},
      suite: {type: 'string'},
      'timeout-seconds': {default: '180', type: 'string'},
      trials: {default: '1', type: 'string'},
      turns: {default: defaultTurns, type: 'string'},
    },
  }).values
}

export function parseRunConfig(values: ReturnType<typeof readOptions>) {
  const provider = providerSchema.parse(values.provider)
  const {judge, model, modelId} = providers[provider]
  const config = z
    .object({
      blueprints: z.boolean().optional(),
      judge: modelId.default(judge),
      'max-calls': z.coerce.number().int().min(1).max(500),
      models: z
        .string()
        .default(model)
        .transform((value) => [...new Set(value.split(',').map((model) => model.trim()))])
        .pipe(z.array(modelId).min(1).max(4)),
      output: z.string().min(1),
      packages: z.string().min(1),
      seed: name,
      smoke: z.boolean(),
      'timeout-seconds': z.coerce.number().int().min(30).max(300),
      trials: z.coerce.number().int().min(1).max(20),
      turns: z.coerce.number().int().min(1).max(20),
    })
    .parse(values)
  return {...config, provider}
}
