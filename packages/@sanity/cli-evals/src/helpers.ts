import {type TargetingMode} from './config.js'

interface TargetingCommands {
  targetingCommands: readonly string[]
  taskCommands: readonly string[]

  requireStackTarget?: boolean
}

export function matchesCommand(args: readonly string[], commands: readonly string[]) {
  return commands.some((command) => {
    const parts = command.split(' ')
    return args[0] === parts.join(':') || parts.every((part, index) => args[index] === part)
  })
}

export function checkTargeting(
  calls: readonly (readonly string[])[],
  targeting: TargetingMode,
  {requireStackTarget, targetingCommands, taskCommands}: TargetingCommands,
) {
  const opposite =
    targeting === 'blueprints'
      ? new Set(['--no-blueprints', '--no-with-blueprints'])
      : new Set(['--blueprints', '--with-blueprints'])
  const rejectExplicitTarget = targeting === 'blueprints' && requireStackTarget
  const relevant = calls
    .map((args) => {
      const separator = args.indexOf('--')
      return separator === -1 ? args : args.slice(0, separator)
    })
    .filter(
      (args) =>
        !args.includes('--help') &&
        !args.includes('-h') &&
        (matchesCommand(args, taskCommands) || matchesCommand(args, targetingCommands)),
    )

  return (
    relevant.some((args) => matchesCommand(args, taskCommands)) &&
    relevant.every(
      (args) =>
        !args.some(
          (arg) =>
            opposite.has(arg) ||
            (rejectExplicitTarget &&
              /^(?:-[pd]|--(?:project(?:-id)?|dataset|organization)(?:=|$))/.test(arg)),
        ),
    )
  )
}
