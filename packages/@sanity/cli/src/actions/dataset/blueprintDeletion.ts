import {assertProjectResourceDeletionAllowed} from '../blueprints/projectResourceDeletion.js'

export function assertDatasetDeletionAllowed(
  projectId: string,
  datasetName: string,
): Promise<void> {
  return assertProjectResourceDeletionAllowed({
    id: datasetName,
    label: `dataset "${datasetName}"`,
    matchesDeclaration: (resource, resolve) =>
      resolve('datasetName' in resource ? resource.datasetName : resource.name) === datasetName,
    projectId,
    type: 'sanity.project.dataset',
  })
}
