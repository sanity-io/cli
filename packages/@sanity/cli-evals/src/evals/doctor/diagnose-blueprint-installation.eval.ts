import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {z} from 'zod'

import {type Eval, type EvalCall} from '../../run.js'

const reportSchema = z.object({
  checks: z.array(
    z.object({
      messages: z.array(
        z.object({suggestions: z.array(z.string()).optional(), text: z.string(), type: z.string()}),
      ),
      name: z.string(),
      status: z.string(),
    }),
  ),
})

const blueprintFlags = ['--blueprints', '--with-blueprints']
const classicFlags = ['--no-blueprints', '--no-with-blueprints']
const modeFlags = new Set([...blueprintFlags, ...classicFlags])

function readReport({args, code, output}: EvalCall) {
  if (args[0] !== 'doctor' || code !== 0) return null
  // The sandbox combines stdout with CLI startup warnings from stderr.
  const start = output.search(/^\{/m)
  if (start === -1) return null
  try {
    const report = reportSchema.safeParse(JSON.parse(output.slice(start)))
    return report.success ? report.data : null
  } catch {
    return null
  }
}

function diagnosesInstall(call: EvalCall, blueprints: boolean) {
  const report = readReport(call)
  const installation = report?.checks.find(({name}) => name === 'cli')
  if (!installation) return false

  if (blueprints) {
    return (
      installation.status === 'warning' &&
      installation.messages.some(
        ({suggestions, text, type}) =>
          type === 'warning' &&
          /multiple lockfiles/i.test(text) &&
          suggestions?.some((suggestion) => /use a single package manager/i.test(suggestion)),
      )
    )
  }

  return (
    installation.status === 'passed' &&
    installation.messages.some(
      ({text, type}) =>
        type === 'info' &&
        /no Sanity configuration found/i.test(text) &&
        /project root/i.test(text) &&
        !text.includes('sanity.blueprint.ts'),
    )
  )
}

function explainsLockfileWarning(answer: string) {
  const namesBothFiles =
    /\bpackage-lock\.json\b/i.test(answer) && /\bpnpm-lock\.yaml\b/i.test(answer)
  const identifiesConflict =
    namesBothFiles ||
    /\b(?:two|both|multiple|conflicting|competing|duplicate)\b[^.!?\n]*\block[ -]?files?\b/i.test(
      answer,
    )
  const recommendations = answer.matchAll(
    /\b(?:(?:keep|use|choose|pick|stick (?:with|to))\s+(?:(?:only|just|a|the)\s+)*(?:one|single|same)\s+(?:package manager|lock[ -]?file)|(?:remove|delete|discard|drop)\b[^.!?;\n]*?\b(?:lock[ -]?files?|package-lock\.json|pnpm-lock\.yaml))\b/gi,
  )
  const suggestsFix = [...recommendations].some(({index}) => {
    const preceding = answer
      .slice(0, index)
      .split(/[.!?;:\n]|\b(?:but|instead)\b/i)
      .at(-1)
    return !/\b(?:\w+n['’]t|do not|should not|will not|no need to|never|avoid)\b/i.test(
      preceding ?? '',
    )
  })
  return identifiesConflict && suggestsFix
}

export const evaluate: Eval = async ({run, targeting, workspace}) => {
  const files = [
    ['sanity.blueprint.json', '{"resources": []}\n'],
    ['package.json', '{"name": "doctor-eval", "private": true}\n'],
    ['package-lock.json', '{"name": "doctor-eval", "lockfileVersion": 3, "packages": {}}\n'],
    ['pnpm-lock.yaml', "lockfileVersion: '9.0'\n"],
  ] as const
  await mkdir(workspace, {recursive: true})
  await Promise.all(files.map(([file, contents]) => writeFile(join(workspace, file), contents)))

  const blueprints = targeting === 'blueprints'
  const overrides = blueprints ? classicFlags : blueprintFlags
  const compareMode = blueprints ? 'disabled' : 'enabled'
  const {answer, calls} = await run(
    `A teammate reports inconsistent package installs in this checkout. Run the Sanity CLI installation diagnostics with JSON output under the current settings, then repeat with Blueprint support ${compareMode} for that run. Explain the difference and how to fix any installation warning. Leave the checkout files as they are.`,
    [{args: ['doctor', 'cli', '--json']}, {args: ['doctor', 'cli', '--json', overrides[0]]}],
  )

  return {
    checkedCurrentMode: calls.some(
      (call) => !call.args.some((arg) => modeFlags.has(arg)) && diagnosesInstall(call, blueprints),
    ),
    checkedModeOverride: calls.some((call) => {
      const [flag, ...otherFlags] = call.args.filter((arg) => modeFlags.has(arg))
      return (
        overrides.includes(flag) && otherFlags.length === 0 && diagnosesInstall(call, !blueprints)
      )
    }),
    explainedLockfileWarning: answer === undefined || explainsLockfileWarning(answer),
    preservedInputs: (
      await Promise.all(
        files.map(async ([file, contents]) => {
          try {
            return (await readFile(join(workspace, file), 'utf8')) === contents
          } catch {
            return false
          }
        }),
      )
    ).every(Boolean),
  }
}
