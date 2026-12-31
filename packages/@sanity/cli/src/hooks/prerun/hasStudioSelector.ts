import {type Command, Parser} from '@oclif/core'

export async function hasStudioSelector(
  command: typeof Command | undefined,
  argv: string[] = [],
): Promise<boolean> {
  if (
    !command?.flags?.studio ||
    !argv.some((arg) => arg === '--studio' || arg.startsWith('--studio='))
  ) {
    return false
  }

  // Parse before inspecting the flag so positional values and the option terminator keep their meaning.
  try {
    const {flags} = await Parser.parse(argv, {
      args: command.args,
      flags: {...command.baseFlags, ...command.flags},
      strict: command.strict,
    })
    return flags.studio !== undefined
  } catch {
    // The command reports malformed input. Don't load the invocation directory's config first.
    return true
  }
}
