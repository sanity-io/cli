/**
 * Serializes the validation rules of a live aspect field definition into
 * Studio's schema manifest format, so environments that read stored
 * `sanity.asset.aspect` documents instead of evaluating the config app (the
 * Media Library MCP, Studio plugin mode) can enforce them without running
 * config code.
 *
 * The stored `definition` stays the stripped, JSON-only mirror produced by
 * `serializeField`; the manifest is written next to it as
 * `validationManifest`. Built-in rules (`required`, `min`, `max`, `regex`, …)
 * serialize as data. What cannot is stored as a bare `custom` marker that
 * readers must treat as "not evaluated", and its path is reported at deploy
 * time:
 *
 * - `Rule.custom` and `Rule.media` callbacks.
 * - Validation callbacks that take a `context` argument, which can only run
 *   during validation.
 * - `Rule.either`/`Rule.all` groups with a member that does not serialize
 *   (a regex, or a custom rule), which readers would otherwise rebuild as a
 *   group that accepts everything.
 * - Rules comparing against another field (`Rule.valueOfField`), which the
 *   manifest would otherwise drop.
 */

import {Schema} from '@sanity/schema'
import {builtinTypes, extractManifestSchemaTypes} from '@sanity/schema/_internal'
import {
  type Schema as CompiledSchema,
  type CustomValidatorResult,
  type Rule,
  type RuleSpec,
  type SchemaType,
  type SchemaValidationValue,
} from '@sanity/types'
import {hasValidationContext, inferFromSchema} from '@sanity/validation/_internal'

/** Bumped when the stored shape changes in a way readers must branch on. */
const VALIDATION_MANIFEST_VERSION = 1

/** The `validationManifest` value stored on a `sanity.asset.aspect` document. */
export interface AspectValidationManifest {
  /** The aspect field in Studio's manifest format, validation included. */
  field: Record<string, unknown>
  version: typeof VALIDATION_MANIFEST_VERSION
}

export interface ExtractedValidationManifest {
  manifest: AspectValidationManifest
  /** Dot-paths (relative to the aspect) of fields with rules stored as "not evaluated". */
  notEvaluatedRulePaths: string[]
}

const WRAPPER_TYPE_NAME = 'mediaLibraryAspectValidationWrapper'

const UNSERIALIZABLE_FLAGS = new Set(['custom', 'media'])

/** Flags that serialize without a constraint; any other member flag without one lost it. */
const CONSTRAINT_FREE_FLAGS = new Set(['email', 'integer', 'reference', 'unique'])

const NOT_EVALUATED_MARKER = {flag: 'custom'}

let builtinSchema: CompiledSchema | undefined

function getBuiltinSchema(): CompiledSchema {
  builtinSchema ??= inferFromSchema(
    Schema.compile({name: 'studio', types: builtinTypes}) as CompiledSchema,
  )
  return builtinSchema
}

/**
 * Compile the live field definition inside a one-field wrapper type, the same
 * way Studio compiles a workspace schema (built-in types as parent, validation
 * callbacks inferred into rules), then extract the field's manifest entry.
 *
 * Calls the field's `validation` callbacks, which is config code: this must
 * only run where the config module itself is evaluated (on deploy).
 */
export function extractValidationManifest(definition: unknown): ExtractedValidationManifest {
  const compiled = Schema.compile({
    name: 'mediaLibraryAspect',
    parent: getBuiltinSchema(),
    types: [{fields: [deferContextCallbacks(definition)], name: WRAPPER_TYPE_NAME, type: 'object'}],
  }) as CompiledSchema
  inferFromSchema(compiled)
  const wrapperType = compiled.get(WRAPPER_TYPE_NAME)
  if (wrapperType) deferFieldReferences(wrapperType, new Set())

  const wrapper = extractManifestSchemaTypes(compiled).find(
    (type) => type.name === WRAPPER_TYPE_NAME,
  )
  const field = wrapper?.fields?.[0] as Record<string, unknown> | undefined
  if (!field) {
    throw new Error('The field produced no schema manifest entry')
  }

  markLossyGroups(field)
  const name = typeof field.name === 'string' ? field.name : ''
  return {
    manifest: {field, version: VALIDATION_MANIFEST_VERSION},
    notEvaluatedRulePaths: [...new Set(collectFieldPaths(field, name, hasUnserializableRule))],
  }
}

/**
 * Dot-paths (relative to the aspect) of fields carrying at least one rule in
 * a stored `validationManifest`. Empty for a missing or unknown manifest.
 */
export function storedValidationRulePaths(validationManifest: unknown): string[] {
  if (!isRecord(validationManifest) || validationManifest.version !== VALIDATION_MANIFEST_VERSION) {
    return []
  }
  const {field} = validationManifest
  if (!isRecord(field)) return []
  const name = typeof field.name === 'string' ? field.name : ''
  return [...new Set(collectFieldPaths(field, name, hasRules))]
}

/**
 * `inferFromSchema` leaves a field's whole validation uncompiled when any of
 * its callbacks takes a `context` argument, and the manifest then drops it
 * without a trace. Replace those callbacks with a custom rule, so the other
 * rules still compile and the field reports its validation as not evaluated.
 */
function deferContextCallbacks(definition: unknown): unknown {
  if (!isRecord(definition)) return definition
  const copy = {...definition}
  if (definition.validation !== undefined) {
    copy.validation = deferValidation(definition.validation)
  }
  if (Array.isArray(definition.fields))
    copy.fields = definition.fields.map((child) => deferContextCallbacks(child))
  if (Array.isArray(definition.of))
    copy.of = definition.of.map((member) => deferContextCallbacks(member))
  return copy
}

function deferValidation(validation: unknown): unknown {
  if (Array.isArray(validation)) return validation.map((entry) => deferValidation(entry))
  if (
    typeof validation === 'function' &&
    hasValidationContext(validation as SchemaValidationValue)
  ) {
    return (rule: Rule) => rule.custom(notEvaluated)
  }
  return validation
}

function notEvaluated(): CustomValidatorResult {
  return true
}

/**
 * A rule comparing against another field holds a symbol-typed constraint,
 * which the manifest drops along with the rule. Replace such rules, including
 * `either`/`all` groups containing one, with a custom rule so the field
 * reports its validation as not evaluated.
 */
function deferFieldReferences(type: SchemaType, visited: Set<SchemaType>): void {
  if (visited.has(type)) return
  visited.add(type)

  if (Array.isArray(type.validation)) {
    // Compiled and inferred, the validation is an array of rules.
    type.validation = (type.validation as Rule[]).map((rule): Rule => {
      if (!isRule(rule) || !rule._rules.some((spec) => referencesField(spec))) return rule
      // `cloneWithRules` appends and `reset` mutates in place, so replace the
      // specs on a plain clone, which keeps the rule's level and message.
      const next = rule.clone()
      next._rules = rule._rules.map((spec) =>
        referencesField(spec) ? {constraint: notEvaluated, flag: 'custom'} : spec,
      )
      return next
    })
  }

  if ('fields' in type) {
    for (const field of type.fields) deferFieldReferences(field.type, visited)
  }
  if ('of' in type) {
    for (const member of type.of) deferFieldReferences(member, visited)
  }
}

function referencesField(spec: RuleSpec): boolean {
  const {constraint} = spec as {constraint?: unknown}
  if (isRecord(constraint) && typeof constraint.type === 'symbol') return true
  if ((spec.flag === 'either' || spec.flag === 'all') && Array.isArray(constraint)) {
    return constraint.some((member) => isRule(member) && member._rules.some(referencesField))
  }
  return false
}

function isRule(value: unknown): value is Rule {
  return isRecord(value) && Array.isArray(value._rules) && typeof value.clone === 'function'
}

/** Store `either`/`all` groups whose members did not serialize as "not evaluated" markers. */
function markLossyGroups(field: Record<string, unknown>): void {
  if (Array.isArray(field.validation)) {
    for (const group of field.validation) {
      if (!isRecord(group) || !Array.isArray(group.rules)) continue
      group.rules = group.rules.map((spec) =>
        isLossyGroupSpec(spec) ? NOT_EVALUATED_MARKER : spec,
      )
    }
  }
  for (const child of childFields(field)) markLossyGroups(child)
}

function isLossyGroupSpec(spec: unknown): boolean {
  if (!isRecord(spec) || (spec.flag !== 'either' && spec.flag !== 'all')) return false
  if (!Array.isArray(spec.constraint)) return true
  return spec.constraint.some(
    (member) =>
      !isRecord(member) || !Array.isArray(member._rules) || member._rules.some(isLossyMemberSpec),
  )
}

function isLossyMemberSpec(spec: unknown): boolean {
  if (!isRecord(spec) || typeof spec.flag !== 'string') return true
  if (UNSERIALIZABLE_FLAGS.has(spec.flag)) return true
  if (spec.flag === 'either' || spec.flag === 'all') return isLossyGroupSpec(spec)
  return spec.constraint === undefined && !CONSTRAINT_FREE_FLAGS.has(spec.flag)
}

function collectFieldPaths(
  field: Record<string, unknown>,
  atPath: string,
  matches: (validation: unknown) => boolean,
): string[] {
  const paths = matches(field.validation) ? [atPath] : []

  if (Array.isArray(field.fields)) {
    for (const child of field.fields) {
      if (isRecord(child) && typeof child.name === 'string') {
        paths.push(...collectFieldPaths(child, `${atPath}.${child.name}`, matches))
      }
    }
  }
  if (Array.isArray(field.of)) {
    for (const member of field.of) {
      if (isRecord(member)) paths.push(...collectFieldPaths(member, `${atPath}[]`, matches))
    }
  }

  return paths
}

function childFields(field: Record<string, unknown>): Record<string, unknown>[] {
  return [
    ...(Array.isArray(field.fields) ? field.fields : []),
    ...(Array.isArray(field.of) ? field.of : []),
  ].filter((child) => isRecord(child))
}

function hasRules(validation: unknown): boolean {
  return (
    Array.isArray(validation) &&
    validation.some(
      (group) => isRecord(group) && Array.isArray(group.rules) && group.rules.length > 0,
    )
  )
}

function hasUnserializableRule(validation: unknown): boolean {
  if (!Array.isArray(validation)) return false
  return validation.some(
    (group) =>
      isRecord(group) &&
      Array.isArray(group.rules) &&
      group.rules.some(
        (rule) =>
          isRecord(rule) && typeof rule.flag === 'string' && UNSERIALIZABLE_FLAGS.has(rule.flag),
      ),
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
