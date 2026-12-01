import {Separator} from '@sanity/cli-core/ux'

interface Choice {
  name: string
  value: string
}

export interface StackPriority {
  label: string
  values: ReadonlySet<string>
}

export function groupStackChoices(
  choices: Choice[],
  stack: StackPriority | undefined,
  otherLabel: string,
): Array<Choice | Separator> {
  if (!stack) return choices

  const unique = [...new Map(choices.map((choice) => [choice.value, choice])).values()]
  const associated = unique.filter(({value}) => stack.values.has(value))
  if (associated.length === 0) return unique

  const other = unique.filter(({value}) => !stack.values.has(value))
  return [
    new Separator(`In Stack ${stack.label}`),
    ...associated,
    ...(other.length > 0 ? [new Separator(otherLabel), ...other] : []),
  ]
}
