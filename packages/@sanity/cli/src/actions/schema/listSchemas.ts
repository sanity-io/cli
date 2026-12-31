import {styleText} from 'node:util'

import {type StoredWorkspaceSchema} from '@sanity/cli-build/_internal/manifest'
import {type Output} from '@sanity/cli-core'
import {getErrorMessage} from '@sanity/cli-core/errors'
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

interface SchemaReadFailure {
  error: unknown
  target: SchemaListTarget
}

export async function listSchemas(options: ListSchemasOptions): Promise<void> {
  const {id, json, output, targets} = options
  const results = await Promise.all(targets.map((target) => readDatasetSchemas(target, id)))
  const schemas: FetchedSchema[] = []
  const failures: SchemaReadFailure[] = []
  for (const result of results) {
    if ('error' in result) {
      failures.push(result)
    } else {
      schemas.push(...result.schemas)
    }
  }

  if (schemas.length === 0) {
    if (failures.length > 0) {
      throw new Error(failures.map((failure) => describeSchemaReadFailure(failure)).join('\n'))
    }

    const datasetString = getDatasetsOutString(targets.map(({dataset}) => dataset))

    throw new Error(
      id
        ? `Schema for id "${id}" not found in ${datasetString}`
        : `No schemas found in ${datasetString}`,
    )
  }

  for (const failure of failures) {
    const message = styleText(
      'yellow',
      `${logSymbols.warning} ${describeSchemaReadFailure(failure)}`,
    )
    if (json) {
      output.logDiagnostic(message)
    } else {
      output.log(message)
    }
  }

  if (json) {
    const documents = schemas.map(({schema}) => schema)
    output.logJson(id ? documents[0] : documents)
  } else {
    printSchemas(output, schemas)
  }
}

async function readDatasetSchemas(
  target: SchemaListTarget,
  id?: string,
): Promise<SchemaReadFailure | {schemas: FetchedSchema[]}> {
  try {
    const schemas = await getSchemas(target.dataset, target.projectId, id)
    return {schemas: schemas.map((schema) => ({schema, target}))}
  } catch (error) {
    return {error, target}
  }
}

function describeSchemaReadFailure({error, target}: SchemaReadFailure): string {
  const {dataset, projectId} = target
  const details = getErrorMessage(error)
  const destination = `dataset "${dataset}" in project "${projectId}"`
  const unauthorized =
    error && typeof error === 'object' && 'statusCode' in error && error.statusCode === 401
  if (unauthorized) {
    return `No permission to read schemas in ${destination}. ${SCHEMA_PERMISSION_HELP_TEXT}\n  ${details}`
  }

  return `Could not read schemas in ${destination}.\n  ${details}`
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
