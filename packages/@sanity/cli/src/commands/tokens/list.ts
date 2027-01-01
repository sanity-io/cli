import {exitCodes, SanityCommand, subdebug} from '@sanity/cli-core'
import {getErrorMessage} from '@sanity/cli-core/errors'

import {resolveBlueprintMode} from '../../actions/targets/blueprintMode.js'
import {resolveProjectForCommand} from '../../actions/targets/resolveProjectForCommand.js'
import {readProjectTarget} from '../../actions/targets/targetEnvironment.js'
import {formatTokenAccess} from '../../actions/tokens/formatTokenAccess.js'
import {
  formatTokenCreator,
  formatTokenDescription,
} from '../../actions/tokens/formatTokenMetadata.js'
import {type Robot} from '../../actions/tokens/types.js'
import {getTokens} from '../../services/tokens.js'
import {getCheckoutBlueprint} from '../../util/checkoutBlueprint.js'
import {resolveTokenScope} from '../../util/resolveTokenScope.js'
import {Table} from '../../util/responsiveTable.js'
import {getBlueprintsFlag, getOrganizationFlag, getProjectIdFlag} from '../../util/sharedFlags.js'
import {describeStackLinkProblem, StackLinkReadError} from '../../util/stackLinkError.js'

const listTokenDebug = subdebug('tokens:list')

export class TokensListCommand extends SanityCommand<typeof TokensListCommand> {
  static override description = 'List API tokens for a project or organization'
  static override enableJsonFlag = true

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %> --organization org123',
      description: 'List tokens managed by an organization',
    },
    {
      command: '<%= config.bin %> <%= command.id %>',
      description: 'List tokens for the project',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --json',
      description: 'List tokens in JSON format',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --project abc123',
      description: 'List tokens for a specific project',
    },
  ]
  static override flags = {
    ...getBlueprintsFlag(),
    ...getOrganizationFlag({
      description: 'List tokens managed by this organization',
      exclusive: ['project'],
      semantics: 'specify',
    }),
    ...getProjectIdFlag({
      description: 'Project ID to list tokens for',
      semantics: 'override',
    }),
  }

  static override hiddenAliases: string[] = ['token:list']

  public async run(): Promise<void> {
    const {flags} = await this.parse(TokensListCommand)
    const {json} = flags
    const outputJson = json ?? false

    const mode = resolveBlueprintMode(flags.blueprints)
    let {organization} = flags
    const directProject = organization ? undefined : readProjectTarget(flags.project)
    if (mode === 'blueprints' && !organization && !directProject) {
      const override = 'Or pass `--project <id>` or `--organization <id>`.'
      let checkout
      try {
        checkout = getCheckoutBlueprint()
      } catch (cause) {
        if (!(cause instanceof StackLinkReadError)) throw cause
        listTokenDebug('Error reading the local Blueprint Stack link', cause)
        this.error(`${cause.message} ${override}`, {exit: exitCodes.USAGE_ERROR})
      }

      if (checkout && 'incompleteLink' in checkout) {
        this.error(`${describeStackLinkProblem(checkout, process.cwd())} ${override}`, {
          exit: exitCodes.USAGE_ERROR,
        })
      }
      if (checkout?.scopeType === 'organization') organization = checkout.scopeId
    }

    const scope = await resolveTokenScope({
      getProjectId:
        mode === 'blueprints'
          ? () =>
              resolveProjectForCommand(
                this,
                flags,
                [{grant: 'read', permission: 'sanity.project.tokens'}],
                mode,
              )
          : async (options) => directProject ?? this.getProjectId(options),
      grant: 'read',
      organization,
    })

    let tokens: Robot[]
    try {
      tokens = await getTokens(scope)
    } catch (error) {
      const message = getErrorMessage(error)
      listTokenDebug(`Error fetching tokens for ${scope.resourceType} ${scope.resourceId}`, error)
      this.error(`Token list retrieval failed:\n${message}`, {exit: exitCodes.RUNTIME_ERROR})
    }

    if (outputJson) {
      this.logJson(tokens)
      return
    }

    if (tokens.length === 0) {
      this.log(`No API tokens found for this ${scope.resourceType}.`)
      return
    }

    const table = new Table({
      columns: [
        {alignment: 'left', name: 'label', title: 'Label'},
        {alignment: 'left', name: 'id', title: 'ID'},
        {
          alignment: 'left',
          name: 'roles',
          title: scope.resourceType === 'organization' ? 'Access' : 'Roles',
        },
        {alignment: 'left', name: 'expires', title: 'Expires'},
        {alignment: 'left', name: 'description', title: 'Description'},
        {alignment: 'left', name: 'createdBy', title: 'Created by'},
      ],
      title: `Found ${tokens.length} API tokens`,
    })

    for (const token of tokens) {
      const roles = formatTokenAccess(token, scope)

      table.addRow({
        createdBy: formatTokenCreator(token.createdBy),
        description: formatTokenDescription(token.description),
        expires: token.expiresAt ? token.expiresAt.slice(0, 10) : 'Never',
        id: token.id,
        label: token.label,
        roles,
      })
    }

    this.log(table.render())
  }
}
