import {Args, Flags} from '@oclif/core'
import {CLIError} from '@oclif/core/errors'
import {type FlagInput} from '@oclif/core/interfaces'
import {exitCodes, SanityCommand, subdebug} from '@sanity/cli-core'
import {getErrorMessage, isProjectRootNotFoundError} from '@sanity/cli-core/errors'
import {input, select} from '@sanity/cli-core/ux'
import {ClientError} from '@sanity/client'

import {
  MissingOrganizationError,
  resolveOrganizationId,
} from '../../actions/context/resolveOrganizationId.js'
import {
  assertDirectResourceWriteAllowed,
  resolveBlueprintMode,
} from '../../actions/targets/blueprintMode.js'
import {MAX_TOKEN_DESCRIPTION_LENGTH} from '../../actions/tokens/constants.js'
import {expiryInDays, parseExpiryDate} from '../../actions/tokens/expiry.js'
import {sanitizeTokenDisplayText} from '../../actions/tokens/formatTokenMetadata.js'
import {
  DEFAULT_ROLE,
  findGrantConflict,
  formatGrant,
  getProjectTokenMembership,
  type Grant,
  isProjectGrant,
  parseGrant,
  projectGrantKey,
  toMemberships,
  VIEWER_PUBLISHED_ROLE,
} from '../../actions/tokens/grants.js'
import {type RobotWithToken} from '../../actions/tokens/types.js'
import {validateRole} from '../../actions/tokens/validateRole.js'
import {promptForGrants} from '../../prompts/promptForGrants.js'
import {promptForProject} from '../../prompts/promptForProject.js'
import {listProjects} from '../../services/projects.js'
import {createOrganizationToken, createToken} from '../../services/tokens.js'
import {getBlueprintsFlag, getOrganizationFlag, getProjectIdFlag} from '../../util/sharedFlags.js'
import {defineCommandTelemetry} from '../../util/telemetry/commandTelemetry.js'

const tokensCreateDebug = subdebug('tokens:create')

type Access = {
  expiresAt: string | undefined
  grants: Grant[]

  organizationId?: string
  roleTitle?: string
}

// Mirrors the expiry presets offered by sanity.io/manage
const EXPIRY_PRESET_DAYS = [30, 60, 90]

const ORGANIZATION_FORBIDDEN_MESSAGE =
  'You need permission to create organization tokens. Grant a single project to create a project token instead.'

export class CreateTokenCommand extends SanityCommand<typeof CreateTokenCommand> {
  static override args = {
    label: Args.string({
      description: 'Label for the new token',
      required: false,
    }),
  }

  static override description =
    'Create a new API token with access to an organization and its projects'

  static override enableJsonFlag = true

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %> "My API Token"',
      description: 'Create a token, choosing its access interactively',
    },
    {
      command:
        '<%= config.bin %> <%= command.id %> "CI Token" --grant context=developer --grant blueprints --grant project:abc123=editor',
      description: 'Create an organization token with Context, Blueprints and project access',
    },
    {
      command: '<%= config.bin %> <%= command.id %> "My Token" --project abc123 --role=editor',
      description: 'Create a project token with editor role',
    },
    {
      command: '<%= config.bin %> <%= command.id %> "CI Token" --role=editor --yes',
      description: 'Create a project token in unattended mode',
    },
    {
      command: '<%= config.bin %> <%= command.id %> "Frontend Token" --role=viewer-published --yes',
      description:
        'Create a project token for a production site that reads only published documents',
    },
    {
      command: '<%= config.bin %> <%= command.id %> "Build Token" --expires-at 2027-01-01',
      description: 'Create a token that expires on a given date',
    },
    {
      command: '<%= config.bin %> <%= command.id %> "API Token" --json',
      description: 'Output token information as JSON',
    },
  ]

  static override flags = {
    ...getBlueprintsFlag(),
    ...getProjectIdFlag({
      description: 'Project ID to create token in',
      semantics: 'override',
    }),
    ...getOrganizationFlag({
      description: 'Organization to create an organization token in',
      semantics: 'override',
    }),
    description: Flags.string({
      description: 'Description of what the token is for (max 500 characters)',
      helpValue: '<text>',
    }),
    'expires-at': Flags.string({
      description: 'Date or timestamp the token expires (ISO 8601; tokens never expire by default)',
      helpValue: '2027-01-01',
    }),
    grant: Flags.string({
      description:
        'Access to grant, as <permission>[=<role>] or project:<projectId>=<role>[,<role>]. Permissions: context, blueprints, media-library, canvas, sdk-apps, access, deploy-studios. Repeatable',
      helpValue: 'context=editor',
      multiple: true,
    }),
    role: Flags.string({
      description:
        'Role to assign on the project. viewer-published reads only published documents, for production sites and apps. viewer also reads drafts and release versions, for previews and Visual Editing. Without --role, unattended mode uses viewer and warns',
      helpValue: 'viewer-published',
    }),
    yes: Flags.boolean({
      char: 'y',
      default: false,
      description: 'Skip prompts and use defaults (unattended mode)',
    }),
  } satisfies FlagInput

  static override hiddenAliases: string[] = ['tokens:add', 'token:add', 'token:create']

  static telemetry = defineCommandTelemetry(this.flags, {redact: ['description']})

  public async run(): Promise<void> {
    const {args, flags} = await this.parse(CreateTokenCommand)
    assertDirectResourceWriteAllowed(resolveBlueprintMode(flags.blueprints), {
      operation: 'create a token',
    })
    const description = this.parseDescriptionFlag(flags.description)
    const {label: givenLabel} = args

    const label = givenLabel === undefined ? await this.promptForLabel() : givenLabel.trim()
    if (!label) {
      this.error('Token label cannot be empty. Pass a non-empty value as the `<label>` argument.', {
        exit: exitCodes.USAGE_ERROR,
      })
    }

    const flagExpiresAt = this.parseExpiryFlag(flags['expires-at'])
    const getExpiry = async () =>
      flags['expires-at'] === undefined ? this.promptForExpiry() : flagExpiresAt
    const flagGrants = (flags.grant ?? []).map((value) => this.parseGrantFlag(value))
    const grantConflict = findGrantConflict(flagGrants)
    if (grantConflict) {
      this.error(grantConflict, {exit: exitCodes.USAGE_ERROR})
    }

    const {expiresAt, grants, organizationId, roleTitle}: Access =
      this.isUnattended() || flagGrants.length > 0 || flags.role !== undefined
        ? {...(await this.getFlagGrants(flagGrants)), expiresAt: await getExpiry()}
        : await this.promptForAccess(getExpiry)

    let token: RobotWithToken
    try {
      token = await this.createTokenForGrants({
        description,
        expiresAt,
        grants,
        label,
        organizationId,
      })
    } catch (error) {
      if (error instanceof CLIError) throw error
      tokensCreateDebug('Error creating token', error)
      this.error(`Token creation failed:\n${getErrorMessage(error)}`, {
        exit: exitCodes.RUNTIME_ERROR,
      })
    }

    if (flags.json) {
      this.logJson(token)
      return
    }

    this.log('API token created')
    this.log(`Label: ${token.label}`)
    const displayDescription = sanitizeTokenDisplayText(token.description)
    if (displayDescription) {
      this.log(`Description: ${displayDescription}`)
    }
    this.log(`ID: ${token.id}`)
    if (roleTitle) {
      this.log(`Role: ${roleTitle}`)
    }
    if (token.expiresAt) {
      this.log(`Expires: ${token.expiresAt}`)
    }
    this.log(`Token: ${token.token}`)
    this.log('')
    this.log("Copy the token now. It won't be shown again.")

    if (!this.isUnattended()) {
      this.log('')
      this.log('To create the same token without prompts:')
      this.log(
        `  ${formatCreateCommand(this.config.bin, {description, expiresAt, grants, label, token})}`,
      )
    }
  }

  private async createTokenForGrants(options: {
    description: string | undefined
    expiresAt: string | undefined
    grants: Grant[]
    label: string
    organizationId: string | undefined
  }): Promise<RobotWithToken> {
    const {description, expiresAt, grants, label} = options
    const projectMembership = getProjectTokenMembership(grants)
    if (projectMembership) {
      const {resourceId: projectId, roleNames} = projectMembership
      return createToken({description, expiresAt, label, projectId, roleNames})
    }

    const organizationId = options.organizationId ?? (await this.resolveOrganization())
    try {
      return await createOrganizationToken({
        description,
        expiresAt,
        label,
        memberships: toMemberships(grants, organizationId),
        organizationId,
      })
    } catch (error) {
      if (error instanceof ClientError && error.statusCode === 403) {
        throw new Error(ORGANIZATION_FORBIDDEN_MESSAGE, {cause: error})
      }
      throw error
    }
  }

  private async getFlagGrants(grants: Grant[]): Promise<{grants: Grant[]; roleTitle?: string}> {
    const {project: projectIdFlag, role} = this.flags
    if (grants.length > 0 && !projectIdFlag && !role) {
      return {grants}
    }

    const projectId = await this.resolveProjectId()
    const projectKey = projectGrantKey(projectId)
    if (grants.some((grant) => grant.key === projectKey)) {
      if (role) {
        this.error(
          `Set the role for project ${projectId} with either --role or --grant ${projectKey}=<role>, not both.`,
          {exit: exitCodes.USAGE_ERROR},
        )
      }
      return {grants}
    }

    if (!role) {
      this.warnViewerDefault('--role ')
    }
    const projectRole = role ? await validateRole(role, projectId, this.output) : DEFAULT_ROLE

    return {
      grants: [...grants, {key: projectKey, roles: [projectRole.name]}],
      roleTitle: grants.length === 0 ? projectRole.title : undefined,
    }
  }

  private parseDescriptionFlag(value: string | undefined): string | undefined {
    const trimmed = value?.trim()
    if (!trimmed) {
      return undefined
    }
    if (trimmed.length > MAX_TOKEN_DESCRIPTION_LENGTH) {
      this.error(`Shorten --description to ${MAX_TOKEN_DESCRIPTION_LENGTH} characters or fewer.`, {
        exit: exitCodes.USAGE_ERROR,
      })
    }
    return trimmed
  }

  private parseExpiryFlag(value: string | undefined): string | undefined {
    if (value === undefined) {
      return undefined
    }

    const parsed = parseExpiryDate(value)
    if ('error' in parsed) {
      this.error(parsed.error, {exit: exitCodes.USAGE_ERROR})
    }

    return parsed.expiresAt
  }

  private parseGrantFlag(value: string): Grant {
    const trimmed = value.trim()
    const parsed = parseGrant(trimmed)
    if ('error' in parsed) {
      this.error(parsed.error, {exit: exitCodes.USAGE_ERROR})
    }

    if (isProjectGrant(parsed.grant) && !trimmed.includes('=')) {
      this.warnViewerDefault(`--grant ${trimmed}=`)
    }

    return parsed.grant
  }

  private async promptForAccess(getExpiry: () => Promise<string | undefined>): Promise<Access> {
    const requestedProjectId = this.flags.project
    const configProjectId = (await this.tryGetCliConfig()).api?.projectId
    const projects = await listProjects({onlyExplicitMembership: false})
    const organizationOf = (projectId: string | undefined) =>
      projects.find((project) => project.id === projectId)?.organizationId ?? undefined
    const organizationId = await this.resolveOrganization({
      fallback: organizationOf(configProjectId),
      preferred: organizationOf(requestedProjectId),
    })
    const organizationProjects = projects.filter(
      (project) => project.organizationId === organizationId,
    )
    if (requestedProjectId && !organizationProjects.some(({id}) => id === requestedProjectId)) {
      this.error(
        `Project ${requestedProjectId} isn't in organization ${organizationId}, or you don't have access to it.`,
        {exit: exitCodes.USAGE_ERROR},
      )
    }

    const expiresAt = await getExpiry()
    const grants = await promptForGrants({
      preselectedProjectId: requestedProjectId,
      projects: organizationProjects,
    })
    return {expiresAt, grants, organizationId}
  }

  private async promptForExpiry(): Promise<string | undefined> {
    if (this.isUnattended()) {
      return undefined // Tokens never expire by default
    }

    const choice = await select({
      choices: [
        {name: 'Never', value: 'never'},
        ...EXPIRY_PRESET_DAYS.map((days) => ({
          name: `${days} days (${expiryInDays(days).slice(0, 10)})`,
          value: String(days),
        })),
        {name: 'Custom date', value: 'custom'},
      ],
      default: 'never',
      message: 'Token expiry:',
    })

    if (choice === 'never') {
      return undefined
    }

    if (choice === 'custom') {
      const value = await input({
        message: 'Expiry date (ISO 8601, e.g. 2027-01-01):',
        validate: (input) => {
          const parsed = parseExpiryDate(input.trim())
          return 'error' in parsed ? parsed.error : true
        },
      })
      const parsed = parseExpiryDate(value.trim())
      return 'error' in parsed ? undefined : parsed.expiresAt
    }

    return expiryInDays(Number(choice))
  }

  private async promptForLabel(): Promise<string> {
    if (this.isUnattended()) {
      this.error('Token label is required. Pass it as the `<label>` argument.', {
        exit: exitCodes.USAGE_ERROR,
      })
    }

    const label = await input({
      message: 'Token label:',
      validate: (value) => {
        if (!value || !value.trim()) {
          return 'Label cannot be empty'
        }
        return true
      },
    })

    return label.trim()
  }

  private async resolveOrganization(
    projectOrganizations: {fallback?: string; preferred?: string} = {},
  ): Promise<string> {
    const {fallback, preferred} = projectOrganizations
    try {
      return await resolveOrganizationId({
        configuredOrganizationId:
          preferred ?? (await this.tryGetCliConfig()).app?.organizationId ?? fallback,
        flagOrganizationId: this.flags.organization,
        unattended: this.isUnattended(),
      })
    } catch (error) {
      tokensCreateDebug('Error resolving organization', error)
      this.error(getErrorMessage(error), {
        exit:
          error instanceof MissingOrganizationError
            ? exitCodes.USAGE_ERROR
            : exitCodes.RUNTIME_ERROR,
      })
    }
  }

  private async resolveProjectId(): Promise<string> {
    if (!this.isUnattended()) {
      return this.getProjectId({
        fallback: () =>
          promptForProject({
            requiredPermissions: [
              {grant: 'read', permission: 'sanity.project.roles'},
              {grant: 'create', permission: 'sanity.project.tokens'},
            ],
          }),
      })
    }

    try {
      return await this.getProjectId()
    } catch (error) {
      if (!isProjectRootNotFoundError(error)) throw error
      this.error(
        'Token access is required. Pass at least one `--grant`, or `--project` to create a project token.',
        {exit: exitCodes.USAGE_ERROR},
      )
    }
  }

  private warnViewerDefault(rolePrefix: string): void {
    this.warn(
      `Creating a token without a role is deprecated and will be an error in a future major version. This token gets viewer access, so anyone with it can read unpublished content, like drafts and release versions. Pass ${rolePrefix}${VIEWER_PUBLISHED_ROLE} to read only published documents, or ${rolePrefix}${DEFAULT_ROLE.name} to keep that access.`,
    )
  }
}

function quoteShellArg(value: string): string {
  return /^[\w./:@=,-]+$/.test(value) ? value : `'${value.replaceAll("'", String.raw`'\''`)}'`
}

function formatCreateCommand(
  bin: string,
  {
    description,
    expiresAt,
    grants,
    label,
    token,
  }: {
    description: string | undefined
    expiresAt: string | undefined
    grants: Grant[]
    label: string
    token: RobotWithToken
  },
): string {
  const organizationId =
    token.managedBy?.resourceType === 'organization' ? token.managedBy.resourceId : undefined
  return [
    `${bin} tokens create`,
    quoteShellArg(label),
    ...(organizationId ? [`--organization ${organizationId}`] : []),
    ...(description ? [`--description ${quoteShellArg(description)}`] : []),
    ...(expiresAt ? [`--expires-at ${expiresAt}`] : []),
    ...grants.map((grant) => `--grant ${formatGrant(grant)}`),
    '--yes',
  ].join(' ')
}
