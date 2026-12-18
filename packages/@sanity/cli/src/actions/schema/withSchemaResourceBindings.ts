import {withBlueprintResourceBindings} from '../../util/withBlueprintResourceBindings.js'
import {
  assertNoResourceDiscoveryInClassicMode,
  getClassicModeFix,
} from '../targets/blueprintMode.js'

export async function withSchemaResourceBindings<T>(
  {blueprints, configPath, workDir}: {blueprints?: boolean; configPath?: string; workDir: string},
  run: () => Promise<T>,
): Promise<T> {
  if (blueprints !== false) return withBlueprintResourceBindings(run)

  const fix = getClassicModeFix({mode: 'classic', reason: 'opted-out'}, workDir)
  await assertNoResourceDiscoveryInClassicMode(workDir, fix, configPath)
  return run()
}
