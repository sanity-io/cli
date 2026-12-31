import {expect, test} from 'vitest'

import {BuildCommand} from '../../../commands/build.js'
import {DevCommand} from '../../../commands/dev.js'
import {PreviewCommand} from '../../../commands/preview.js'
import {collectTelemetryFlags} from '../../../util/telemetry/commandTelemetry.js'
import {hasStudioSelector} from '../hasStudioSelector.js'

test.each([BuildCommand, DevCommand, PreviewCommand])(
  'detects explicit Studio targeting and omits the Studio name from telemetry for $name',
  async (command) => {
    for (const argv of [['--studio', 'private-studio'], ['--studio=private-studio']]) {
      await expect(hasStudioSelector(command, argv)).resolves.toBe(true)
      expect(collectTelemetryFlags(argv, command.flags, command.telemetry)).toEqual(['--studio'])
    }
    await expect(hasStudioSelector(command, [])).resolves.toBe(false)
  },
)
