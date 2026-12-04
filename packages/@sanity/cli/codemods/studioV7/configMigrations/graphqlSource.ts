// jscodeshift runs transforms from its own install; `Collection#find(j.X)` reads as an array call
/* oxlint-disable n-js/no-unpublished-import, unicorn/no-array-callback-reference, unicorn/no-array-method-this-argument */
import {findProperty, lineOf, removeProperty, valueOf} from '../config'
import {type MigrationFinding} from './helpers'
import {type ConfigMigration} from './types'

/**
 * Each workspace is its own single source in Studio v7, so a GraphQL API selects it with
 * `workspace` alone (sanity#17028). A `source` that names its own workspace is redundant.
 */
export const graphqlSource: ConfigMigration = {
  appliesTo: 'cliConfig',
  id: 'graphql-source',
  migrate: ({j, root}) => {
    const findings: MigrationFinding[] = []

    for (const object of root.find(j.ObjectExpression).nodes()) {
      const apis = valueOf(findProperty(object, 'graphql'))
      if (!j.ArrayExpression.check(apis)) continue

      for (const api of apis.elements) {
        if (!j.ObjectExpression.check(api)) continue
        const source = findProperty(api, 'source')
        if (!source) continue
        const sourceName = valueOf(source)
        const workspaceName = valueOf(findProperty(api, 'workspace'))
        const same =
          j.StringLiteral.check(sourceName) &&
          (j.StringLiteral.check(workspaceName)
            ? workspaceName.value === sourceName.value
            : !findProperty(api, 'workspace') && sourceName.value === 'default')

        if (same) {
          removeProperty(api, 'source')
          findings.push({
            action: 'applied',
            line: lineOf(source),
            message: 'Removed `source` from a GraphQL API: it named its own workspace.',
          })
        } else {
          findings.push({
            action: 'manual',
            line: lineOf(source),
            message:
              'Studio v7 has no workspace sources, so a GraphQL API that names a `source` fails. Configure that source as its own workspace, select it with `workspace`, and remove `source`.',
          })
        }
      }
    }

    return findings
  },
  pr: 17_028,
}
