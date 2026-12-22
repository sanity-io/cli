import {Args, Flags} from '@oclif/core'
import {exitCodes, SanityCommand, subdebug} from '@sanity/cli-core'
import {requiredWhenUnattended} from '@sanity/cli-core/flags'
import {input, select} from '@sanity/cli-core/ux'

import {resolveBlueprintMode} from '../../actions/targets/blueprintMode.js'
import {resolveProjectForCommand} from '../../actions/targets/resolveProjectForCommand.js'
import {type Role} from '../../actions/users/types.js'
import {validateEmail} from '../../actions/users/validateEmail.js'
import {getProjectRoles, inviteUser} from '../../services/projects.js'
import {getBlueprintsFlag, getProjectIdFlag} from '../../util/sharedFlags.js'

const QUOTA_ERROR_MESSAGE =
  'Project is already at user quota, add billing details to the project in order to allow overage charges.'

const usersInviteDebug = subdebug('users:invite')

export class UsersInviteCommand extends SanityCommand<typeof UsersInviteCommand> {
  static override args = {
    email: Args.string({
      description: 'Email address to invite',
      required: false,
    }),
  }

  static override description = 'Invite a new user to the project'

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %>',
      description: 'Invite a new user to the project (prompt for details)',
    },
    {
      command: '<%= config.bin %> <%= command.id %> pippi@sanity.io',
      description: 'Send a new user invite to the email "pippi@sanity.io", prompt for role',
    },
    {
      command: '<%= config.bin %> <%= command.id %> pippi@sanity.io --role administrator',
      description: 'Send a new user invite to the email "pippi@sanity.io", as administrator',
    },
    {
      command: '<%= config.bin %> <%= command.id %> pippi@sanity.io --project abc123',
      description: 'Invite a user to a specific project',
    },
  ]

  static override flags = {
    ...getBlueprintsFlag(),
    ...getProjectIdFlag({
      description: 'Project ID to invite user to',
      semantics: 'override',
    }),
    role: requiredWhenUnattended(
      Flags.string({
        description: 'Role to invite the user as',
      }),
    ),
  }

  static override hiddenAliases: string[] = ['user:invite']

  public async run(): Promise<void> {
    const {email: selectedEmail} = this.args
    const {blueprints, role: selectedRole} = this.flags
    const normalizedEmail = selectedEmail?.trim()

    if (this.isUnattended() && !normalizedEmail) {
      this.error('Email address is required. Pass it as the `<email>` argument.', {
        exit: exitCodes.USAGE_ERROR,
      })
    }

    if (selectedEmail !== undefined) {
      const validation = validateEmail(normalizedEmail ?? '')
      if (validation !== true) this.error(validation, {exit: exitCodes.USAGE_ERROR})
    }

    const projectId = await resolveProjectForCommand(
      this,
      this.flags,
      [
        {grant: 'read', permission: 'sanity.project.roles'},
        {grant: 'invite', permission: 'sanity.project.members'},
      ],
      resolveBlueprintMode(blueprints),
    )

    let roles: Role[]
    try {
      roles = (await getProjectRoles(projectId)).filter((role) => role.appliesToUsers)
    } catch (error) {
      usersInviteDebug('Error fetching roles', error)
      this.error('Error fetching roles', {exit: exitCodes.RUNTIME_ERROR})
    }

    const email = normalizedEmail || (await this.promptForEmail())
    const roleSelection = selectedRole || (await this.promptForRole(roles))
    const role = roles.find(({name}) => name.toLowerCase() === roleSelection.toLowerCase())

    if (!role) {
      this.error(
        `Role name "${roleSelection}" not found. Available roles: ${roles.map((r) => r.name).join(', ')}`,
        {exit: exitCodes.USAGE_ERROR},
      )
    }

    try {
      await inviteUser({email, projectId, role: role.name})

      this.log(`Invitation sent to ${email}`)
    } catch (error) {
      usersInviteDebug(`Error inviting user`, error)
      if ((error as Error & {statusCode: number}).statusCode === 402) {
        this.error(QUOTA_ERROR_MESSAGE, {exit: exitCodes.RUNTIME_ERROR})
      }

      this.error(`Error inviting user`, {exit: exitCodes.RUNTIME_ERROR})
    }
  }

  private async promptForEmail(): Promise<string> {
    return input({
      message: 'Email to invite:',
      transformer: (val: string) => val.trim(),
      validate: validateEmail,
    })
  }

  private async promptForRole(roles: Role[]): Promise<string> {
    return select({
      choices: roles.map((role) => ({
        name: `${role.title} (${role.description || 'No description'})`,
        value: role.name,
      })),
      message: 'Which role should the user have?',
    })
  }
}
