import {type Rule} from '@sanity/types'
import {describe, expect, test} from 'vitest'

import {serializeField} from '../aspectSync/contract.js'
import {extractValidationManifest} from '../aspectSync/validationManifest.js'
import {aspectDocumentToFieldModule, type GeneratedFieldModule} from '../pullAspects.js'

/** Deploy a live definition into a stored aspect document, then pull it back. */
function pull(definition: Record<string, unknown>): GeneratedFieldModule {
  const name = String(definition.name)
  const {document} = serializeField({name, src: `./${name}.ts`, title: name}, definition)
  const outcome = aspectDocumentToFieldModule({
    ...document,
    validationManifest: extractValidationManifest(definition).manifest,
  })
  if (outcome.status !== 'generated') throw new Error(outcome.reasons.join('; '))
  return outcome
}

/** Evaluate a generated module, with the `sanity` definers as the identity they are at runtime. */
function evaluate(source: string): Record<string, unknown> {
  const body = source.replace(/^import .*\n/, '').replace('export default ', 'return ')
  // oxlint-disable-next-line no-new-func -- the generated module is the subject under test
  const factory = new Function('defineField', 'defineArrayMember', body)
  return factory(identity, identity)
}

function identity(value: unknown): unknown {
  return value
}

const roundTrips: Array<{definition: Record<string, unknown>; label: string}> = [
  {
    definition: {name: 'caption', type: 'string', validation: (rule: Rule) => rule.required()},
    label: 'required',
  },
  {
    definition: {
      name: 'rating',
      type: 'number',
      validation: (rule: Rule) => rule.positive().precision(2).greaterThan(1).lessThan(100),
    },
    label: 'number bounds',
  },
  {
    definition: {
      name: 'code',
      type: 'string',
      validation: (rule: Rule) => [
        rule.regex(/^a\/b$/i, {invert: true, name: 'slashy'}).info('Looks odd'),
        rule.uppercase().warning(),
        rule.length(5).error('Five characters'),
      ],
    },
    label: 'regex, casing, levels and messages',
  },
  {
    definition: {
      name: 'link',
      type: 'url',
      validation: (rule: Rule) => rule.uri({allowRelative: true, scheme: ['https', /^ftp/]}),
    },
    label: 'uri options',
  },
  {
    definition: {
      name: 'tone',
      options: {list: ['calm', 'loud']},
      type: 'string',
      validation: (rule: Rule) => rule.required(),
    },
    label: 'options.list',
  },
  {
    definition: {
      name: 'takenAt',
      type: 'datetime',
      validation: (rule: Rule) => rule.min('2020-01-01T00:00:00Z'),
    },
    label: 'date bounds',
  },
  {
    definition: {
      name: 'short',
      type: 'string',
      validation: (rule: Rule) => rule.either([rule.max(5), rule.min(10)]),
    },
    label: 'either',
  },
  {
    definition: {
      fields: [
        {name: 'metaTitle', type: 'string', validation: (rule: Rule) => rule.max(60)},
        {name: 'metaDescription', type: 'text'},
      ],
      name: 'seo',
      type: 'object',
    },
    label: 'nested fields',
  },
  {
    definition: {
      name: 'tags',
      of: [{type: 'string', validation: (rule: Rule) => rule.max(20)}],
      type: 'array',
      validation: (rule: Rule) => rule.min(1).max(3),
    },
    label: 'array members',
  },
  {
    definition: {
      name: 'pairs',
      of: [
        {
          fields: [{name: 'key', type: 'string', validation: (rule: Rule) => rule.required()}],
          name: 'pair',
          type: 'object',
        },
        {
          fields: [{name: 'note', type: 'string', validation: (rule: Rule) => rule.max(40)}],
          name: 'remark',
          type: 'object',
        },
      ],
      type: 'array',
    },
    label: 'named object members',
  },
]

describe('pulled validation', () => {
  test.each(roundTrips)('round-trips $label through deploy and pull', ({definition}) => {
    const {source, warnings} = pull(definition)

    expect(warnings).toEqual([])
    expect(extractValidationManifest(evaluate(source))).toEqual(
      extractValidationManifest(definition),
    )
  })

  test('prints readable rule chains', () => {
    const {source} = pull({
      name: 'caption',
      type: 'string',
      validation: (rule: Rule) => [rule.required().max(80), rule.min(3).warning('A bit short')],
    })

    expect(source).toContain(
      "\n  validation: (rule) => [rule.required().max(80), rule.min(3).warning('A bit short')],\n",
    )
  })

  test('marks custom validation with a TODO, keeps the other rules, and warns', () => {
    const {source, warnings} = pull({
      fields: [
        {
          name: 'holder',
          type: 'string',
          validation: (rule: Rule) => [rule.required(), rule.custom(() => true)],
        },
        {
          name: 'year',
          type: 'number',
          validation: (rule: Rule, context: unknown) => (context ? rule.min(1900) : rule),
        },
      ],
      name: 'copyright',
      type: 'object',
    })

    expect(source).toContain(
      `      // TODO: add back the custom validation, which the stored aspect could not carry
      validation: (rule) => rule.required(),`,
    )
    expect(source).toContain(
      `      // TODO: add back the custom validation, which the stored aspect could not carry
    }),`,
    )
    expect(warnings).toEqual([
      expect.stringContaining('Custom validation on copyright.holder, copyright.year cannot'),
    ])
  })

  test('prints a stored pattern only as a single regex literal', () => {
    const {source} = aspectDocumentToFieldModule({
      _id: 'code',
      definition: {name: 'code', type: 'string'},
      validationManifest: {
        field: {
          name: 'code',
          type: 'string',
          validation: [
            {
              level: 'error',
              rules: [{constraint: {pattern: '/a/;globalThis.pwned=1;//'}, flag: 'regex'}],
            },
          ],
        },
        version: 1,
      },
    }) as GeneratedFieldModule

    expect(source).toContain(
      String.raw`validation: (rule) => rule.regex(/a\/;globalThis.pwned=1;\//),`,
    )
    evaluate(source)
    expect('pwned' in globalThis).toBe(false)
  })

  test('leaves the module without validation when the manifest is for another field', () => {
    const {source, warnings} = aspectDocumentToFieldModule({
      _id: 'caption',
      definition: {name: 'caption', type: 'string'},
      validationManifest: {field: {name: 'other', type: 'string', validation: []}, version: 1},
    }) as GeneratedFieldModule

    expect(source).not.toContain('validation')
    expect(warnings).toEqual([])
  })
})
