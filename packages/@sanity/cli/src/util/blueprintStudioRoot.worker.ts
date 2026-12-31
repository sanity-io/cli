import {parentPort, workerData} from 'node:worker_threads'

import {findBlueprintStudio, type NamedBlueprintStudioLookup} from './blueprintStudio.js'

const {name, workDir} = workerData as {name: string; workDir: string}
const lookup = await findBlueprintStudio(workDir, name)
const result: NamedBlueprintStudioLookup<{root: string}> =
  lookup.status === 'loaded'
    ? {...lookup, studio: lookup.studio ? {root: lookup.studio.root} : undefined}
    : lookup
parentPort?.postMessage(result)
