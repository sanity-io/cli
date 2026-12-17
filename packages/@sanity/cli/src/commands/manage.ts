import {Flags} from '@oclif/core'
import {type FlagInput} from '@oclif/core/interfaces'
import {exitCodes, getSanityUrl, getStudioConfig, SanityCommand} from '@sanity/cli-core'
import open from 'open'

import {getManageUrl} from '../actions/projects/getManageUrl.js'
import {resolveBlueprintMode} from '../actions/targets/blueprintMode.js'
import {getCheckoutBlueprint} from '../util/checkoutBlueprint.js'
import {getBlueprintsFlag} from '../util/sharedFlags.js'

export class ManageCommand extends SanityCommand<typeof ManageCommand> {
  static override description = 'Open project settings in your browser'
  static override flags = {
    ...getBlueprintsFlag(),
    'print-url': Flags.boolean({description: 'Print the Dashboard URL'}),
  } satisfies FlagInput

  public async run(): Promise<void> {
    const {flags} = await this.parse(ManageCommand)
    const url =
      resolveBlueprintMode(flags.blueprints) === 'blueprints'
        ? this.getBlueprintManageUrl()
        : getManageUrl(await this.getStudioProjectId())

    if (flags['print-url']) {
      this.log(url)
      return
    }

    this.log(`Opening ${url}`)
    await open(url)
  }

  private getBlueprintManageUrl(): string {
    let link
    try {
      link = getCheckoutBlueprint()
    } catch {
      this.error('Could not read the local Stack link. Check `.sanity/blueprint.config.json`.', {
        exit: exitCodes.USAGE_ERROR,
      })
    }

    if (!link || 'incompleteLink' in link) {
      this.error(
        'Run `sanity blueprints config --edit` to link a Stack before opening Dashboard.',
        {
          exit: exitCodes.USAGE_ERROR,
        },
      )
    }

    return link.scopeType === 'organization'
      ? getSanityUrl(`/organizations/${link.scopeId}`)
      : getManageUrl(link.scopeId)
  }

  private async getStudioProjectId(): Promise<string | undefined> {
    const cliConfig = await this.getCliConfig()
    let projectId = cliConfig?.api?.projectId

    if (!projectId) {
      const projectRoot = await this.getProjectRoot()
      const config = await getStudioConfig(projectRoot.directory, {resolvePlugins: false})
      if (!Array.isArray(config) && config.projectId) {
        projectId = config.projectId
      }
    }

    return projectId
  }
}
