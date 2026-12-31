import {relative} from 'node:path'

import {type CheckoutStack, inspectCheckoutBlueprint} from './checkoutBlueprint.js'

export function createStudioStackWarning({
  commandId,
  warn,
  workDir,
}: {
  commandId: string
  warn: (message: string) => void
  workDir: string
}): (blueprint: CheckoutStack) => void {
  let warned = false

  return (blueprint) => {
    if (warned || workDir === blueprint.directory) return

    const studio = inspectCheckoutBlueprint(workDir)
    if (!studio || studio.directory === blueprint.directory || 'unlinked' in studio) return

    if (
      'stackId' in studio &&
      studio.stackId === blueprint.stackId &&
      studio.scopeType === blueprint.scopeType &&
      studio.scopeId === blueprint.scopeId
    ) {
      return
    }

    warned = true
    const ignored = 'stackId' in studio ? formatStack(studio) : 'an invalid Stack link'
    const studioDir = relative(process.cwd(), studio.directory) || '.'
    const blueprintDir = relative(process.cwd(), blueprint.directory) || '.'
    warn(
      `\`sanity ${commandId}\` uses the Blueprint's ${formatStack(blueprint)} and ignores ${ignored} in \`${studioDir}\`. ` +
        `To change the Stack, run \`sanity blueprints config --edit\` in \`${blueprintDir}\`.`,
    )
  }
}

function formatStack({scopeId, scopeType, stackId}: CheckoutStack) {
  return `Stack ${stackId} (${scopeType} ${scopeId})`
}
