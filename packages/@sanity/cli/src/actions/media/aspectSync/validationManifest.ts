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
 * serialize as data. `Rule.custom` and `Rule.media` callbacks cannot, so they
 * are stored as bare `custom`/`media` markers that readers must treat as "not
 * evaluated", and their paths are reported at deploy time.
 */

import {Schema} from '@sanity/schema'
import {builtinTypes, extractManifestSchemaTypes} from '@sanity/schema/_internal'
import {type Schema as CompiledSchema} from '@sanity/types'
import {inferFromSchema} from '@sanity/validation/_internal'

/** Bumped when the stored shape changes in a way readers must branch on. */
const VALIDATION_MANIFEST_VERSION = 1

/** The `validationManifest` value stored on a `sanity.asset.aspect` document. */
export interface AspectValidationManifest {
  /** The aspect field in Studio's manifest format, validation included. */
  field: Record<string, unknown>
  version: typeof VALIDATION_MANIFEST_VERSION
}

export interface ExtractedValidationManifest {
  /** Dot-paths (relative to the aspect) of fields with rules that were not serialized. */
  customRulePaths: string[]
  manifest: AspectValidationManifest
}

const WRAPPER_TYPE_NAME = 'mediaLibraryAspectValidationWrapper'

const UNSERIALIZABLE_FLAGS = new Set(['custom', 'media'])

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
    types: [{fields: [definition], name: WRAPPER_TYPE_NAME, type: 'object'}],
  }) as CompiledSchema
  inferFromSchema(compiled)

  const wrapper = extractManifestSchemaTypes(compiled).find(
    (type) => type.name === WRAPPER_TYPE_NAME,
  )
  const field = wrapper?.fields?.[0] as Record<string, unknown> | undefined
  if (!field) {
    throw new Error('The field produced no schema manifest entry')
  }

  const customRulePaths = collectCustomRulePaths(
    field,
    typeof field.name === 'string' ? field.name : '',
  )
  return {
    customRulePaths: [...new Set(customRulePaths)],
    manifest: {field, version: VALIDATION_MANIFEST_VERSION},
  }
}

function collectCustomRulePaths(field: Record<string, unknown>, atPath: string): string[] {
  const paths = hasUnserializableRule(field.validation) ? [atPath] : []

  if (Array.isArray(field.fields)) {
    for (const child of field.fields) {
      if (isRecord(child) && typeof child.name === 'string') {
        paths.push(...collectCustomRulePaths(child, `${atPath}.${child.name}`))
      }
    }
  }
  if (Array.isArray(field.of)) {
    for (const member of field.of) {
      if (isRecord(member)) paths.push(...collectCustomRulePaths(member, `${atPath}[]`))
    }
  }

  return paths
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
