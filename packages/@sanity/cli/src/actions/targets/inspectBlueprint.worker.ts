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
const targets: BlueprintContentTarget[] = []
for (const {name, type} of blueprint.resources ?? []) {
  if (type === 'sanity.project' || type === 'sanity.project.dataset') targets.push({name, type})
}
parentPort.postMessage(targets)
