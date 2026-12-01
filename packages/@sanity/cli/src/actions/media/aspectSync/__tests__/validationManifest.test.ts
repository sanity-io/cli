import {type CustomValidator, type Rule} from '@sanity/types'
import {describe, expect, test, vi} from 'vitest'

import {extractValidationManifest} from '../validationManifest.js'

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
      customRulePaths: [],
      manifest: {
        field: {
          name: 'description',
          type: 'string',
          validation: [{level: 'error', rules: [{constraint: 'required', flag: 'presence'}]}],
        },
        version: 1,
      },
    })
  })

  test('stores nested rules and keeps fields without rules', () => {
    const {customRulePaths, manifest} = extractValidationManifest(seo)

    expect(customRulePaths).toEqual([])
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
    const {customRulePaths, manifest} = extractValidationManifest(definition)

    expect(customRulePaths).toEqual([path])
    expect(JSON.stringify(manifest)).toContain('{"flag":"custom"}')
  })

  test('reports custom rules on array members once', () => {
    const {customRulePaths} = extractValidationManifest({
      name: 'tags',
      of: [
        {type: 'string', validation: (rule: Rule) => rule.custom(() => true)},
        {type: 'number', validation: (rule: Rule) => rule.custom(() => true)},
      ],
      type: 'array',
    })

    expect(customRulePaths).toEqual(['tags[]'])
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
