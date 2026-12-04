import {type BlueprintResource} from '@sanity/blueprints'
import {type Output} from '@sanity/cli-core'

export function printResourceDeclaration(
  output: Pick<Output, 'log'>,
  resource: BlueprintResource,
): void {
  output.log('Add this resource to your Blueprint, then run `sanity blueprints plan`.')
  output.log(JSON.stringify(resource, null, 2))
}
