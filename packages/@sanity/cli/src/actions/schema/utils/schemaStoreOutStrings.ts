export function getDatasetsOutString(datasets: string[]) {
  return datasets.length === 1
    ? `dataset "${datasets[0]}"`
    : `datasets ${getStringArrayOutString(datasets)}`
}

export function formatSchemaTarget({dataset, projectId}: {dataset: string; projectId: string}) {
  return `dataset "${dataset}" in project "${projectId}"`
}

function getStringArrayOutString(array: string[]) {
  return `[${array.map((d) => `"${d}"`).join(',')}]`
}

export function getStringList(array: string[]) {
  return array.map((s) => `- "${s}"`).join('\n')
}
