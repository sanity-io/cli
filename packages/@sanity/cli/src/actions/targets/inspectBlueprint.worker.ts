import {pathToFileURL} from 'node:url'
import {parentPort, workerData} from 'node:worker_threads'

import {loadBlueprintFile} from '@sanity/blueprints/resolve'
import {createJiti} from 'jiti'

import {type BlueprintContentTarget} from './findLocalTargetSource.js'

const path: unknown = workerData
if (!parentPort || typeof path !== 'string') {
  throw new Error('Expected a Blueprint path in a worker thread')
}

const {blueprint} = await loadBlueprintFile(path, {
  // Match Runtime's Blueprint loader for both CommonJS and ES module manifests.
  loader: (file) =>
    createJiti(file, {moduleCache: false}).import(pathToFileURL(file).href, {default: true}),
})
const valuePrefix = '$.values.'
const targets: BlueprintContentTarget[] = []
for (const resource of blueprint.resources ?? []) {
  const {name, type} = resource
  if (type === 'sanity.project') targets.push({name, type})
  if (type === 'sanity.project.dataset') {
    let project = 'project' in resource ? resource.project : undefined
    if (typeof project === 'string' && project.startsWith(valuePrefix)) {
      project = blueprint.values?.[project.slice(valuePrefix.length)]
    }
    targets.push({name, project: typeof project === 'string' ? project : undefined, type})
  }
}
parentPort.postMessage(targets)
