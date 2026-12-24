import {type Plugin} from 'vite'

import {type ExportUsageCollector} from '../exportUsage/createExportUsageCollector.js'

/**
 * Records which sanity internals and deprecated exports each module imports.
 *
 * Runs before other plugins, so it sees the original import specifiers before any
 * alias rewrite, and it never changes the code.
 *
 * @internal
 */
export function sanityExportUsagePlugin(collector: ExportUsageCollector): Plugin {
  return {
    apply: 'build',
    enforce: 'pre',
    name: 'sanity/export-usage',
    transform: {
      filter: {code: /['"]sanity(\/[^'"]*)?['"]/},
      handler(code, id) {
        collector.add(code, id)
        return null
      },
    },
  }
}
