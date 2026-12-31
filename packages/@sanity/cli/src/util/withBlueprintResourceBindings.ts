import {dirname} from 'node:path'

import {getCliExecutionContext} from '@sanity/cli-core/executionContext'
import {type ResourceBinding, withStudioWorkerBindings} from '@sanity/cli-core/tasks'

import {
  assertNoResourceDiscoveryInClassicMode,
  getClassicModeFix,
  resolveStudioBlueprintMode,
} from '../actions/targets/blueprintMode.js'
import {readResourceBindings} from '../server/resourceBindings.js'

interface StudioBindingOptions {
  workDir: string

  blueprints?: boolean
  checkClassicDiscovery?: boolean
  configPath?: string
}

export async function withBlueprintResourceBindings<T>(
  {blueprints, checkClassicDiscovery = true, configPath, workDir}: StudioBindingOptions,
  run: (declared: boolean) => T,
): Promise<Awaited<T>> {
  if (getCliExecutionContext()) return await run(false)

  const mode = await resolveStudioBlueprintMode(blueprints, workDir, configPath)
  if (mode.reason === 'declared') {
    const blueprintDir = dirname(mode.blueprintPath)
    let bindings: Promise<ResourceBinding[]> | undefined
    return await withStudioWorkerBindings(
      workDir,
      () => {
        bindings ??= readResourceBindings(blueprintDir).catch((error: unknown) => {
          bindings = undefined
          throw error
        })
        return bindings
      },
      () => run(true),
    )
  }

  switch (mode.reason) {
    case 'blueprint-outside-project':
    case 'blueprint-unreadable':
    case 'no-blueprint-file':
    case 'not-declared':
    case 'opted-out': {
      if (checkClassicDiscovery) {
        await assertNoResourceDiscoveryInClassicMode(
          workDir,
          getClassicModeFix(mode, workDir),
          configPath,
        )
      }
      return await run(false)
    }
    default: {
      return await run(false)
    }
  }
}
