import {styleText} from 'node:util'

import {type StoredWorkspaceSchema} from '@sanity/cli-build/_internal/manifest'
import {type Output} from '@sanity/cli-core'
import {logSymbols} from '@sanity/cli-core/ux'

import {getSchemas} from '../../services/schemas.js'
import {Table} from '../../util/responsiveTable.js'
import {getDatasetsOutString} from './utils/schemaStoreOutStrings.js'
import {SCHEMA_PERMISSION_HELP_TEXT} from './utils/schemaStoreValidation.js'

interface ListSchemasOptions {
  json: boolean
  output: Output
  targets: SchemaListTarget[]

  id?: string
}

interface SchemaListTarget {
  dataset: string
  projectId: string
}

interface FetchedSchema {
  schema: StoredWorkspaceSchema
  target: SchemaListTarget
}

class DatasetError extends Error {
  public dataset: string
  public projectId: string
  constructor(args: {dataset: string; options?: ErrorOptions; projectId: string}) {
    super((args.options?.cause as {message?: string})?.message, args.options)
    this.projectId = args.projectId
    this.dataset = args.dataset
    this.name = 'DatasetError'
  }
}

export async function listSchemas(options: ListSchemasOptions): Promise<void> {
  const {id, json, output, targets} = options
  const schemas = await getDatasetSchemas(targets, id)
  const parsedSchemas = parseSchemas(schemas, output, json)

  if (parsedSchemas.length === 0) {
    const datasetString = getDatasetsOutString(targets.map(({dataset}) => dataset))

    throw new Error(
      id
        ? `Schema for id "${id}" not found in ${datasetString}`
        : `No schemas found in ${datasetString}`,
    )
  }

  if (json) {
    const documents = parsedSchemas.map(({schema}) => schema)
    output.logJson(id ? documents[0] : documents)
  } else {
    printSchemas(output, parsedSchemas)
  }
}

async function getDatasetSchemas(targets: SchemaListTarget[], id?: string) {
  return Promise.allSettled(
    targets.map(async (target) => {
      const {dataset, projectId} = target
      try {
        const schemas = await getSchemas(dataset, projectId, id)
        return schemas.map((schema) => ({schema, target}))
      } catch (error) {
        throw new DatasetError({dataset, options: {cause: error}, projectId})
      }
    }),
  )
}

function parseSchemas(
  schemas: PromiseSettledResult<FetchedSchema[]>[],
  output: Output,
  json: boolean,
) {
  return schemas.flatMap((schema) => {
    if (schema.status === 'fulfilled') return schema.value

    const error = schema.reason
    const logDiagnostic = json ? output.logDiagnostic.bind(output) : output.log.bind(output)

    if (error instanceof DatasetError) {
      if (
        'cause' in error &&
        error.cause &&
        typeof error.cause === 'object' &&
        'statusCode' in error.cause &&
        error.cause.statusCode === 401
      ) {
        logDiagnostic(
          styleText(
            'yellow',
            `${logSymbols.warning} ↳ No permissions to read schema from "${error.dataset}". ${
              SCHEMA_PERMISSION_HELP_TEXT
            }:\n  ${styleText('red', `${error.message}`)}`,
          ),
        )
        return []
      }

      logDiagnostic(
        styleText('red', `↳ Failed to fetch schema from "${error.dataset}":\n  ${error.message}`),
      )
      return []
    } else {
      //hubris inc: given the try-catch wrapping all the full promise "this should never happen"
      throw error
    }
  })
}

function printSchemas(output: Output, schemas: FetchedSchema[]) {
  const rows = schemas
    .toSorted((a, b) => (b.schema._createdAt || '').localeCompare(a.schema._createdAt || ''))
    .map(({schema: {_createdAt, _id, workspace}, target}) => ({
      CreatedAt: _createdAt,
      Dataset: target.dataset,
      Id: _id,
      ProjectId: target.projectId,
      Workspace: workspace.name,
    }))

  const table = new Table({
    columns: [
      {alignment: 'left', name: 'Id'},
      {alignment: 'left', name: 'Workspace'},
      {alignment: 'left', name: 'Dataset'},
      {alignment: 'left', name: 'ProjectId'},
      {alignment: 'left', name: 'CreatedAt'},
    ],
  })

  table.addRows(rows)
  output.log(table.render())
}
