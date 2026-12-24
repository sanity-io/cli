import {Args} from '@oclif/core'
import {exitCodes, SanityCommand, subdebug} from '@sanity/cli-core'

import {formatFailure} from '../../actions/hook/formatFailure.js'
import {type DeliveryAttempt} from '../../actions/hook/types.js'
import {resolveBlueprintMode} from '../../actions/targets/blueprintMode.js'
import {resolveProjectForCommand} from '../../actions/targets/resolveProjectForCommand.js'
import {getHookAttempt} from '../../services/hooks.js'
import {getBlueprintsFlag, getProjectIdFlag} from '../../util/sharedFlags.js'

const attemptDebug = subdebug('hook:attempt')

export class AttemptHookCommand extends SanityCommand<typeof AttemptHookCommand> {
  static override args = {
    attemptId: Args.string({
      description: 'The delivery attempt ID to get details for',
      required: true,
    }),
  }
  static override description = 'Print details of a given webhook delivery attempt'

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %> abc123',
      description: 'Print details of webhook delivery attempt with ID abc123',
    },
    {
      command: '<%= config.bin %> <%= command.id %> abc123 --project projectId',
      description: 'Get attempt details for a specific project',
    },
  ]

  static override flags = {
    ...getBlueprintsFlag(),
    ...getProjectIdFlag({
      description: 'Project ID to view webhook attempt for',
      semantics: 'override',
    }),
  }

  static override hiddenAliases: string[] = ['hook:attempt']

  public async run() {
    const {args, flags} = await this.parse(AttemptHookCommand)
    const {attemptId} = args

    const projectId = await resolveProjectForCommand(
      this,
      flags,
      [{grant: 'read', permission: 'sanity.project.webhooks'}],
      resolveBlueprintMode(flags.blueprints),
    )

    let attempt: DeliveryAttempt
    try {
      attempt = await getHookAttempt({attemptId, projectId})
    } catch (error) {
      const err = error as Error
      attemptDebug(`Error fetching hook attempt ${attemptId}`, err)
      this.error(`Hook attempt retrieval failed:\n${err.message}`, {exit: exitCodes.RUNTIME_ERROR})
    }

    const {createdAt, failureReason, inProgress, resultBody, resultCode} = attempt

    this.log(`Date: ${createdAt}`)
    this.log(`Status: ${this.getStatus(attempt)}`)
    this.log(`Status code: ${resultCode}`)

    if (attempt.isFailure) {
      this.log(`Failure: ${formatFailure(attempt)}`)
    }

    if (!inProgress && (!failureReason || failureReason === 'http')) {
      const body = resultBody ? `\n---\n${resultBody}\n---\n` : '<empty>'
      this.log(`Response body: ${body}`)
    }
  }

  private getStatus(attempt: DeliveryAttempt): string {
    if (attempt.isFailure) {
      return 'Failed'
    }

    if (attempt.inProgress) {
      return 'In progress'
    }

    return 'Delivered'
  }
}
