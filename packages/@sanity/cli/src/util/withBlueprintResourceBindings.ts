import {getCliExecutionContext} from '@sanity/cli-core/executionContext'
import {type ResourceBinding, withStudioWorkerBindings} from '@sanity/cli-core/tasks'

import {readResourceBindings} from '../server/resourceBindings.js'

export function withBlueprintResourceBindings<T>(run: () => T): T {
  if (getCliExecutionContext()) return run()
  const lookups = new Map<string, Promise<ResourceBinding[]>>()
  return withStudioWorkerBindings((workDir) => {
    let bindings = lookups.get(workDir)
    if (!bindings) {
      bindings = readResourceBindings(workDir)
      lookups.set(workDir, bindings)
    }
    return bindings
  }, run)
}
