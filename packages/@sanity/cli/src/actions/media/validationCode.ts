/**
 * Turns the validation rules stored in a `sanity.asset.aspect` document's
 * `validationManifest` back into `validation` callbacks for the field modules
 * `sanity media pull-aspects` generates, so a pull followed by a deploy keeps
 * the rules.
 *
 * Only rules stored as data come back. Custom callbacks are stored as bare
 * markers, so the affected fields get a TODO in place of the rule and are
 * reported.
 */

/** Generated source for an object member, printed verbatim instead of as a JSON value. */
export class SourceCode {
  constructor(
    /** `null` prints only the TODO line. */
    readonly code: string | null,
    /** Printed as a `// TODO:` line above the member. */
    readonly todo?: string,
  ) {}
}

export interface DefinitionWithValidation {
  definition: Record<string, unknown>
  /** Dot-paths (relative to the aspect) of fields with rules that could not be generated. */
  incompletePaths: string[]
}

const NOT_GENERATED_TODO = 'add back the custom validation, which the stored aspect could not carry'

/**
 * Attach the stored rules of `validationManifest` to the stored definition,
 * as `validation` members holding generated code. Fields are matched by name,
 * array members by name and then type. An unknown or missing manifest leaves
 * the definition as it is.
 */
export function withStoredValidation(
  definition: Record<string, unknown>,
  validationManifest: unknown,
): DefinitionWithValidation {
  const incompletePaths: string[] = []
  const field =
    isRecord(validationManifest) && validationManifest.version === 1
      ? validationManifest.field
      : undefined
  if (!isRecord(field) || field.name !== definition.name) {
    return {definition, incompletePaths}
  }
  const name = typeof definition.name === 'string' ? definition.name : ''
  return {definition: attach(definition, field, name, incompletePaths), incompletePaths}
}

function attach(
  definition: Record<string, unknown>,
  field: Record<string, unknown>,
  atPath: string,
  incompletePaths: string[],
): Record<string, unknown> {
  const result = {...definition}

  if (Array.isArray(field.validation)) {
    const options = isRecord(definition.options) ? definition.options : {}
    const {code, complete} = validationCode(field.validation, {hasList: 'list' in options})
    if (!complete) incompletePaths.push(atPath)
    if (code !== undefined || !complete) {
      result.validation = new SourceCode(code ?? null, complete ? undefined : NOT_GENERATED_TODO)
    }
  }

  if (Array.isArray(definition.fields) && Array.isArray(field.fields)) {
    const manifestFields = field.fields.filter((child) => isRecord(child))
    result.fields = definition.fields.map((child) => {
      if (!isRecord(child)) return child
      const match = manifestFields.find((candidate) => candidate.name === child.name)
      return match
        ? attach(child, match, `${atPath}.${String(child.name)}`, incompletePaths)
        : child
    })
  }

  if (Array.isArray(definition.of) && Array.isArray(field.of)) {
    const unmatched = field.of.filter((member) => isRecord(member))
    result.of = definition.of.map((member) => {
      if (!isRecord(member)) return member
      const index = findMemberIndex(unmatched, member)
      if (index === -1) return member
      const [match] = unmatched.splice(index, 1)
      return attach(member, match, `${atPath}[]`, incompletePaths)
    })
  }

  return result
}

function findMemberIndex(candidates: Record<string, unknown>[], member: Record<string, unknown>) {
  if (typeof member.name === 'string') {
    const byName = candidates.findIndex((candidate) => candidate.name === member.name)
    if (byName !== -1) return byName
  }
  return candidates.findIndex(
    (candidate) => candidate.type === member.type && candidate.name === undefined,
  )
}

/**
 * The `validation` source for one field's stored rule groups: a single rule
 * chain, or an array of chains when the rules use several levels or messages.
 */
function validationCode(
  groups: unknown[],
  options: {hasList: boolean},
): {code: string | undefined; complete: boolean} {
  let complete = true
  const chains: string[] = []
  for (const group of groups) {
    if (!isRecord(group) || !Array.isArray(group.rules)) {
      complete = false
      continue
    }
    const chain = ruleChain(group.rules, options)
    if (chain.code === undefined) {
      complete = false
      continue
    }
    if (!chain.complete) complete = false
    if (chain.code !== '') chains.push(`rule${chain.code}${levelCode(group)}`)
  }

  if (chains.length === 0) return {code: undefined, complete}
  const body = chains.length === 1 ? chains[0] : `[${chains.join(', ')}]`
  return {code: `(rule) => ${body}`, complete}
}

function levelCode(group: Record<string, unknown>): string {
  const message = typeof group.message === 'string' ? quote(group.message) : ''
  if (group.level === 'warning') return `.warning(${message})`
  if (group.level === 'info') return `.info(${message})`
  return message ? `.error(${message})` : ''
}

/**
 * The chained calls for one rule group, e.g. `.required().max(60)`. A rule
 * that cannot be generated is left out and marks the chain incomplete; a chain
 * left with no calls is `undefined`.
 */
function ruleChain(
  specs: unknown[],
  options: {hasList: boolean},
): {code: string | undefined; complete: boolean} {
  let complete = true
  let code = ''
  for (const spec of specs) {
    const call = isRecord(spec) ? ruleCall(spec, options) : null
    if (call === null) complete = false
    else code += call
  }
  return {code: code === '' && !complete ? undefined : code, complete}
}

/** One chained call, `''` for a rule that needs none, `null` for one that cannot be generated. */
function ruleCall(spec: Record<string, unknown>, options: {hasList: boolean}): string | null {
  const {constraint, flag} = spec
  switch (flag) {
    case 'all':
    case 'either': {
      return groupCall(flag, constraint, options)
    }
    case 'assetRequired': {
      return '.assetRequired()'
    }
    case 'email':
    case 'integer':
    case 'reference':
    case 'unique': {
      return `.${flag}()`
    }
    case 'greaterThan':
    case 'length':
    case 'lessThan':
    case 'max':
    case 'min': {
      return typeof constraint === 'number' || typeof constraint === 'string'
        ? `.${flag}(${literal(constraint)})`
        : null
    }
    case 'precision': {
      return typeof constraint === 'number' ? `.precision(${constraint})` : null
    }
    case 'presence': {
      return constraint === 'required' ? '.required()' : '.optional()'
    }
    case 'regex': {
      return regexCall(constraint)
    }
    case 'stringCasing': {
      return constraint === 'uppercase' || constraint === 'lowercase' ? `.${constraint}()` : null
    }
    case 'type': {
      return ''
    }
    case 'uri': {
      return uriCall(constraint)
    }
    case 'valid': {
      // `options.list` implies the rule; the generated module keeps the list.
      if (options.hasList) return ''
      return Array.isArray(constraint) && constraint.every((value) => isScalar(value))
        ? `.valid([${constraint.map((value) => literal(value)).join(', ')}])`
        : null
    }
    default: {
      return null
    }
  }
}

function regexCall(constraint: unknown): string | null {
  if (!isRecord(constraint)) return null
  const pattern = regexLiteral(constraint.pattern)
  if (pattern === null) return null
  const regexOptions = [
    typeof constraint.name === 'string' ? `name: ${quote(constraint.name)}` : undefined,
    constraint.invert === true ? 'invert: true' : undefined,
  ].filter((entry) => entry !== undefined)
  return regexOptions.length > 0
    ? `.regex(${pattern}, {${regexOptions.join(', ')}})`
    : `.regex(${pattern})`
}

function uriCall(constraint: unknown): string | null {
  const uriOptions = isRecord(constraint) && isRecord(constraint.options) ? constraint.options : {}
  const entries: string[] = []
  if (Array.isArray(uriOptions.scheme)) {
    const schemes = uriOptions.scheme.map((scheme) => regexLiteral(scheme))
    if (schemes.includes(null)) return null
    // The default scheme list is http and https; only print a narrower or wider one.
    const printed = schemes.join(', ')
    if (printed !== '/^http$/, /^https$/') entries.push(`scheme: [${printed}]`)
  }
  for (const key of ['allowCredentials', 'allowRelative', 'relativeOnly']) {
    if (uriOptions[key] === true) entries.push(`${key}: true`)
  }
  return entries.length > 0 ? `.uri({${entries.join(', ')}})` : '.uri()'
}

function groupCall(
  flag: 'all' | 'either',
  constraint: unknown,
  options: {hasList: boolean},
): string | null {
  if (!Array.isArray(constraint)) return null
  const members: string[] = []
  for (const member of constraint) {
    if (!isRecord(member) || !Array.isArray(member._rules)) return null
    const chain = ruleChain(member._rules, options)
    if (chain.code === undefined || !chain.complete) return null
    members.push(`rule${chain.code}`)
  }
  return `.${flag}([${members.join(', ')}])`
}

/**
 * A stored `/source/flags` pattern as a regex literal. Rebuilt through
 * `RegExp`, whose `source` escapes slashes and line breaks, so the stored
 * string can only ever print as a single, valid literal.
 */
function regexLiteral(pattern: unknown): string | null {
  if (typeof pattern !== 'string') return null
  const match = /^\/(.*)\/([a-z]*)$/s.exec(pattern)
  if (!match) return null
  try {
    const regex = new RegExp(match[1], match[2])
    return `/${regex.source}/${regex.flags}`
  } catch {
    return null
  }
}

function literal(value: boolean | number | string | null): string {
  return typeof value === 'string' ? quote(value) : String(value)
}

function isScalar(value: unknown): value is boolean | number | string | null {
  return value === null || ['boolean', 'number', 'string'].includes(typeof value)
}

/** A single-quoted JS string literal. */
export function quote(value: string): string {
  const escaped = value
    .replaceAll('\\', String.raw`\\`)
    .replaceAll("'", String.raw`\'`)
    .replaceAll('\n', String.raw`\n`)
    .replaceAll('\r', String.raw`\r`)
    .replaceAll('\t', String.raw`\t`)
  return `'${escaped}'`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
