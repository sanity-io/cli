import {type CustomValidator, type Rule} from '@sanity/types'
import {describe, expect, test, vi} from 'vitest'

import {extractValidationManifest, storedValidationRulePaths} from '../validationManifest.js'

// Shapes from the reference media-library config app's field modules.
const description = {
  name: 'description',
  title: 'Description',
  type: 'string',
  validation: (rule: Rule) => rule.required(),
}

const seo = {
  fields: [
    {
      name: 'metaTitle',
      title: 'Meta title',
      type: 'string',
      validation: (rule: Rule) => rule.max(60),
    },
    {name: 'metaDescription', title: 'Meta description', type: 'text'},
    {name: 'keywords', of: [{type: 'string'}], title: 'Keywords', type: 'array'},
  ],
  initialValue: () => ({keywords: [], metaDescription: '', metaTitle: ''}),
  name: 'seo',
  title: 'SEO',
  type: 'object',
}

const copyright = {
  fields: [
    {
      name: 'holder',
      title: 'Holder',
      type: 'string',
      validation: (rule: Rule) => rule.custom(() => true),
    },
    {name: 'year', title: 'Year', type: 'number'},
  ],
  name: 'copyright',
  title: 'Copyright',
  type: 'object',
}

const notes = {
  components: {input: () => null},
  fields: [
    {
      components: {input: () => null},
      name: 'text',
      options: {maxLength: 500},
      title: 'Text',
      type: 'text',
      validation: (rule: Rule) => rule.custom(() => true),
    },
  ],
  name: 'notes',
  title: 'Notes',
  type: 'object',
}

describe('extractValidationManifest', () => {
  test('stores a top-level required rule', () => {
    // Manifests omit titles that match the start-cased name.
    expect(extractValidationManifest(description)).toEqual({
      manifest: {
        field: {
          name: 'description',
          type: 'string',
          validation: [{level: 'error', rules: [{constraint: 'required', flag: 'presence'}]}],
        },
        version: 1,
      },
      notEvaluatedRulePaths: [],
    })
  })

  test('stores nested rules and keeps fields without rules', () => {
    const {manifest, notEvaluatedRulePaths} = extractValidationManifest(seo)

    expect(notEvaluatedRulePaths).toEqual([])
    expect(manifest.field).toMatchObject({
      fields: [
        {
          name: 'metaTitle',
          validation: [{level: 'error', rules: [{constraint: 60, flag: 'max'}]}],
        },
        {name: 'metaDescription', type: 'text'},
        {name: 'keywords', of: [{type: 'string'}], type: 'array'},
      ],
      name: 'seo',
      type: 'object',
    })
    const fields = manifest.field.fields as Record<string, unknown>[]
    expect(fields.filter((field) => 'validation' in field).map((field) => field.name)).toEqual([
      'metaTitle',
    ])
  })

  test.each([
    {definition: copyright, path: 'copyright.holder'},
    {definition: notes, path: 'notes.text'},
  ])('stores $path custom validation as a marker and reports it', ({definition, path}) => {
    const {manifest, notEvaluatedRulePaths} = extractValidationManifest(definition)

    expect(notEvaluatedRulePaths).toEqual([path])
    expect(JSON.stringify(manifest)).toContain('{"flag":"custom"}')
  })

  test('reports custom rules on array members once', () => {
    const {notEvaluatedRulePaths} = extractValidationManifest({
      name: 'tags',
      of: [
        {type: 'string', validation: (rule: Rule) => rule.custom(() => true)},
        {type: 'number', validation: (rule: Rule) => rule.custom(() => true)},
      ],
      type: 'array',
    })

    expect(notEvaluatedRulePaths).toEqual(['tags[]'])
  })

  test('never runs custom validators, and stores only JSON', () => {
    const validator = vi.fn<CustomValidator>(() => true)
    const {manifest} = extractValidationManifest({
      ...notes,
      fields: [{name: 'text', type: 'text', validation: (rule: Rule) => rule.custom(validator)}],
    })

    expect(validator).not.toHaveBeenCalled()
    // structuredClone throws on functions, which a stored document cannot hold.
    expect(structuredClone(manifest)).toEqual(manifest)
    expect(JSON.stringify(manifest)).not.toContain('components')
  })

  test('keeps rules next to a callback that takes context, and marks that callback', () => {
    const {manifest, notEvaluatedRulePaths} = extractValidationManifest({
      ...description,
      validation: [
        (rule: Rule) => rule.max(10),
        (rule: Rule, context: unknown) => (context ? rule.required() : rule),
      ],
    })

    expect(manifest.field.validation).toEqual([
      {level: 'error', rules: [{constraint: 10, flag: 'max'}]},
      {level: 'error', rules: [{flag: 'custom'}]},
    ])
    expect(notEvaluatedRulePaths).toEqual(['description'])
  })

  test('marks a lone callback that takes context on a nested field', () => {
    const {manifest, notEvaluatedRulePaths} = extractValidationManifest({
      ...seo,
      fields: [
        {
          name: 'metaTitle',
          type: 'string',
          validation: (rule: Rule, _context: unknown) => rule.required(),
        },
      ],
    })

    expect(manifest.field.fields).toEqual([
      {
        name: 'metaTitle',
        type: 'string',
        validation: [{level: 'error', rules: [{flag: 'custom'}]}],
      },
    ])
    expect(notEvaluatedRulePaths).toEqual(['seo.metaTitle'])
  })

  test.each([
    {label: 'a regex', member: (rule: Rule) => rule.regex(/^x$/i)},
    {label: 'a custom rule', member: (rule: Rule) => rule.custom(() => true)},
  ])('marks an either() group with $label member as not evaluated', ({member}) => {
    const {manifest, notEvaluatedRulePaths} = extractValidationManifest({
      ...description,
      validation: (rule: Rule) => rule.required().either([member(rule), rule.email()]),
    })

    expect(manifest.field.validation).toEqual([
      {
        level: 'error',
        rules: [{constraint: 'required', flag: 'presence'}, {flag: 'custom'}],
      },
    ])
    expect(notEvaluatedRulePaths).toEqual(['description'])
  })

  test('keeps an either() group whose members all serialize', () => {
    const {manifest, notEvaluatedRulePaths} = extractValidationManifest({
      ...description,
      validation: (rule: Rule) => rule.either([rule.max(5), rule.email()]),
    })

    expect(JSON.stringify(manifest.field.validation)).toContain('"flag":"either"')
    expect(notEvaluatedRulePaths).toEqual([])
  })

  test('marks a rule comparing against another field, and keeps the rest of its chain', () => {
    const {manifest, notEvaluatedRulePaths} = extractValidationManifest({
      fields: [
        {name: 'lowest', type: 'number'},
        {
          name: 'highest',
          type: 'number',
          validation: (rule: Rule) =>
            rule.min(rule.valueOfField('lowest')).max(100).warning('Too hot'),
        },
      ],
      name: 'temperature',
      type: 'object',
    })

    expect(manifest.field.fields).toEqual([
      {name: 'lowest', type: 'number'},
      {
        name: 'highest',
        type: 'number',
        validation: [
          {
            level: 'warning',
            message: 'Too hot',
            rules: [{flag: 'custom'}, {constraint: 100, flag: 'max'}],
          },
        ],
      },
    ])
    expect(notEvaluatedRulePaths).toEqual(['temperature.highest'])
  })

  test('marks an either() group with a member comparing against another field', () => {
    const {manifest, notEvaluatedRulePaths} = extractValidationManifest({
      ...description,
      validation: (rule: Rule) =>
        rule.required().either([rule.max(rule.valueOfField('limit')), rule.max(5)]),
    })

    expect(manifest.field.validation).toEqual([
      {level: 'error', rules: [{constraint: 'required', flag: 'presence'}, {flag: 'custom'}]},
    ])
    expect(notEvaluatedRulePaths).toEqual(['description'])
  })

  test('throws when a validation callback throws', () => {
    expect(() =>
      extractValidationManifest({
        ...description,
        validation: () => {
          throw new Error('Rule builder exploded')
        },
      }),
    ).toThrow('Rule builder exploded')
  })
})

describe('storedValidationRulePaths', () => {
  test('lists the paths with stored rules, including not evaluated markers', () => {
    const {manifest} = extractValidationManifest({
      ...seo,
      fields: [...seo.fields, ...copyright.fields],
    })

    expect(storedValidationRulePaths(manifest)).toEqual(['seo.metaTitle', 'seo.holder'])
  })

  test.each([undefined, {}, {field: {name: 'caption'}, version: 2}])(
    'is empty for %j',
    (validationManifest) => {
      expect(storedValidationRulePaths(validationManifest)).toEqual([])
    },
  )
})
