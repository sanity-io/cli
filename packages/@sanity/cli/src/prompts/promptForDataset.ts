import {select} from '@sanity/cli-core/ux'
import {type DatasetsResponse} from '@sanity/client'

import {groupStackChoices, type StackPriority} from './stackChoices.js'

interface PromptForDatasetOptions {
  datasets: DatasetsResponse

  allowCreation?: boolean
  projectId?: string
  stack?: StackPriority
}

export const NEW_DATASET_VALUE = '-NEW-'

/**
 * Prompts the user to select a dataset from a list of datasets
 *
 * @param datasets - The list of datasets to choose from
 * @param allowCreation - Whether to allow the user to create a new dataset
 * @returns The selected dataset name
 *
 * @internal
 */
export async function promptForDataset(options: PromptForDatasetOptions): Promise<string> {
  const {allowCreation, datasets, projectId, stack} = options

  const datasetChoices = datasets.map((dataset) => ({
    name: dataset.name,
    value: dataset.name,
  }))
  const choices = groupStackChoices(
    projectId ? datasetChoices.toSorted((a, b) => a.name.localeCompare(b.name)) : datasetChoices,
    stack,
    'Other datasets',
  )

  if (allowCreation) {
    choices.unshift({name: 'Create new dataset', value: NEW_DATASET_VALUE})
  }

  return select({
    choices,
    message: projectId ? `Select a dataset in project ${projectId}` : 'Select the dataset name:',
  })
}
