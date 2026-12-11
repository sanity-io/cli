import {type FlagInput} from '@oclif/core/interfaces'
import {exitCodes} from '@sanity/cli-core'

import {contextCommand} from '../../actions/context/contextCommand.js'
import {resolveBlueprintMode} from '../../actions/targets/blueprintMode.js'
import {getBlueprintsFlag} from '../../util/sharedFlags.js'

const BaseCommand = contextCommand('context create')

export class CreateKnowledgeBaseCommand extends BaseCommand {
  static override flags = {
    ...BaseCommand.flags,
    ...getBlueprintsFlag(),
  } satisfies FlagInput

  public override async run(): Promise<void> {
    if (resolveBlueprintMode(this.flags.blueprints === true) === 'blueprints') {
      this.error(
        'Blueprints mode is active. Add the knowledge base to your Blueprint with `defineContextKnowledgeBase`, then run `sanity blueprints plan` and `sanity blueprints deploy`. To create it directly, rerun with `--no-blueprints`.',
        {exit: exitCodes.USAGE_ERROR},
      )
    }

    await super.run()
  }
}
