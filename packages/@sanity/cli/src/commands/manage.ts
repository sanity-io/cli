import {Flags} from '@oclif/core'
import {type FlagInput} from '@oclif/core/interfaces'
import {exitCodes, getSanityUrl, getStudioConfig, SanityCommand} from '@sanity/cli-core'
import open from 'open'

import {getManageUrl} from '../actions/projects/getManageUrl.js'
import {resolveBlueprintMode} from '../actions/targets/blueprintMode.js'
import {getCheckoutBlueprint} from '../util/checkoutBlueprint.js'
import {loadOptionalCliConfig} from '../util/loadOptionalCliConfig.js'
import {getBlueprintsFlag} from '../util/sharedFlags.js'
import {describeStackLinkProblem, StackLinkReadError} from '../util/stackLinkError.js'
import {withBlueprintResourceBindings} from '../util/withBlueprintResourceBindings.js'

export class ManageCommand extends SanityCommand<typeof ManageCommand> {
  static override description = 'Open project settings in your browser'
  static override flags = {
    ...getBlueprintsFlag(),
    'print-url': Flags.boolean({description: 'Print the Dashboard URL without opening a browser'}),
  } satisfies FlagInput

  public async run(): Promise<void> {
    const {flags} = await this.parse(ManageCommand)
    let url: string
    if (resolveBlueprintMode(flags.blueprints) === 'blueprints') {
      url = this.getBlueprintManageUrl()
    } else {
      const projectId = await this.getStudioProjectId(flags['print-url'], flags.blueprints)
      url = getManageUrl(projectId)
    }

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
    } catch (cause) {
      if (!(cause instanceof StackLinkReadError)) throw cause
      this.error(cause.message, {exit: exitCodes.USAGE_ERROR})
    }

    if (!link) {
      this.error(
        'This Blueprint has no linked Stack. Run `sanity blueprints config --edit` to link one.',
        {
          exit: exitCodes.USAGE_ERROR,
        },
      )
    }
    if ('incompleteLink' in link) {
      this.error(describeStackLinkProblem(link, process.cwd()), {exit: exitCodes.USAGE_ERROR})
    }

    return link.scopeType === 'organization'
      ? getSanityUrl(`/organizations/${link.scopeId}`)
      : getManageUrl(link.scopeId)
  }

  private async getStudioProjectId(
    requireProject: boolean,
    blueprints?: boolean,
  ): Promise<string | undefined> {
    const cliConfig = await loadOptionalCliConfig(() => this.getCliConfig())
    if (cliConfig?.api?.projectId) {
      return cliConfig.api.projectId
    }

    const projectRoot = await this.getProjectRoot()
    const config = await withBlueprintResourceBindings(
      {blueprints, workDir: projectRoot.directory},
      () => getStudioConfig(projectRoot.directory, {resolvePlugins: false}),
    )
    if (Array.isArray(config)) {
      const projectId = config[0]?.projectId
      if (projectId && config.every((workspace) => workspace.projectId === projectId)) {
        return projectId
      }
      if (!requireProject) {
        return undefined
      }
      this.error('Set `api.projectId` in the CLI config to choose a project for this Studio.', {
        exit: exitCodes.RUNTIME_ERROR,
      })
    }

    if (requireProject && !config.projectId) {
      this.error(
        'Set `api.projectId` in the CLI config or `projectId` in the Studio config to print its Dashboard URL.',
        {exit: exitCodes.RUNTIME_ERROR},
      )
    }

    return config.projectId || undefined
  }
}
