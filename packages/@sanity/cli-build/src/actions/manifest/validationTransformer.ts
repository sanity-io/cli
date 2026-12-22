import {type Rule, type RuleSpec, type SchemaType} from '@sanity/types'

import {isType} from './schemaTypeHelpers.js'
import {type SerializableProp} from './transformerUtils.js'
import {type ManifestValidationGroup, type ManifestValidationRule} from './types.js'

type Validation = Record<string, never> | {validation: ManifestValidationGroup[]}
type ManifestValidationFlag = ManifestValidationRule['flag']
type ValidationRuleTransformer = (rule: RuleSpec) => ManifestValidationRule | undefined

const transformTypeValidationRule: ValidationRuleTransformer = (rule) => {
  return {
    ...rule,
    constraint:
      'constraint' in rule &&
      (typeof rule.constraint === 'string'
        ? rule.constraint.toLowerCase()
        : retainSerializablePropsForValidation(rule.constraint)),
  }
}

const validationRuleTransformers: Partial<
  Record<ManifestValidationFlag, ValidationRuleTransformer>
> = {
  type: transformTypeValidationRule,
}

/**
 * Every `email` and `reference` type gets these rules when a schema is compiled.
 */
function isImpliedByType(flag: ManifestValidationFlag, type: SchemaType): boolean {
  return (flag === 'email' || flag === 'reference') && isType(type, flag)
}

/**
 * Transforms the validation rules of a schema type to their manifest representation
 */
export function transformValidation(
  type: SchemaType,
  retainSerializableProps: (value: unknown, depth?: number) => SerializableProp,
): Validation {
  const {validation} = type
  const validationArray = (Array.isArray(validation) ? validation : [validation]).filter(
    (value): value is Rule => typeof value === 'object' && '_type' in value,
  )

  // we don't want type in the output as that is implicitly given by the typedef itself an will only bloat the payload
  const disallowedFlags = new Set(['type'])

  const serializedValidation = validationArray
    .map(({_level, _message, _rules}) => {
      const message: Partial<Pick<ManifestValidationGroup, 'message'>> =
        typeof _message === 'string' ? {message: _message} : {}
      const hasCustomLevelOrMessage = _level !== 'error' || 'message' in message

      const serializedRules = _rules
        .filter((rule) => {
          // Rules such as `integer` and `unique` are fully described by their flag.
          if (!('constraint' in rule)) {
            return true
          }

          const {constraint, flag} = rule

          if (disallowedFlags.has(flag)) {
            return false
          }

          // Validation rules that refer to other fields use symbols, which cannot be serialized. It would
          // be possible to transform these to a serializable type, but we haven't implemented that for now.
          const isFieldReference =
            typeof constraint === 'object' &&
            'type' in constraint &&
            typeof constraint.type === 'symbol' &&
            (constraint.type.description === 'FIELD_REF' ||
              constraint.type.description === '@sanity/schema/field-ref')

          return !isFieldReference
        })
        // Rebuilding the type adds its implied rules again, so they are only written when nothing
        // else in the group carries the level or message the author set.
        .filter(
          (rule, _index, rules) =>
            !isImpliedByType(rule.flag, type) ||
            (hasCustomLevelOrMessage && rules.every(({flag}) => isImpliedByType(flag, type))),
        )
        .map((rule) => {
          const transformer: ValidationRuleTransformer =
            validationRuleTransformers[rule.flag] ??
            ((spec) => retainSerializableProps(spec) as ManifestValidationRule)

          const transformedRule = transformer(rule)

          if (!transformedRule) {
            return
          }

          return transformedRule
        })
        .filter((rule) => rule !== undefined)

      return {
        level: _level,
        rules: serializedRules,
        ...message,
      }
    })
    .filter((group) => group.rules.length > 0)

  return serializedValidation.length > 0 ? {validation: serializedValidation} : {}
}

/**
 * Helper function to retain serializable props specifically for validation transformation.
 * This is used internally by transformTypeValidationRule.
 */
function retainSerializablePropsForValidation(value: unknown): SerializableProp {
  if (value === null || value === undefined) {
    return undefined
  }

  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    if (value === '') {
      return undefined
    }
    return value
  }

  if (value instanceof RegExp) {
    return value.toString()
  }

  if (Array.isArray(value)) {
    const items = value
      .map((item) => retainSerializablePropsForValidation(item))
      .filter((item) => item !== undefined)
    return items.length > 0 ? (items as SerializableProp) : undefined
  }

  if (typeof value === 'object') {
    const entries = Object.entries(value)
      .map(([key, val]) => [key, retainSerializablePropsForValidation(val)])
      .filter(([, val]) => val !== undefined)
    return entries.length > 0 ? Object.fromEntries(entries) : undefined
  }

  return undefined
}
