import {exitCodes, SanityCommand} from '@sanity/cli-core'
import {getCliUserConfigPath} from '@sanity/cli-core/config'
import {logSymbols} from '@sanity/cli-core/ux'

import {formatKeyValue, sectionHeader} from '../../actions/debug/output.js'
import {getProjectClaimStatus} from '../../services/projects.js'
import {Table} from '../../util/responsiveTable.js'
import {getProjectIdFlag} from '../../util/sharedFlags.js'
import {
  readUnclaimedProjects,
  removeUnclaimedProject,
  UNCLAIMED_PROJECTS_CONFIG_KEY,
  type UnclaimedProjectRecord,
} from '../../util/unclaimedProjects.js'

function isExpired(record: UnclaimedProjectRecord): boolean {
  return Date.parse(record.expiresAt) <= Date.now()
}

export class UnclaimedProjectsCommand extends SanityCommand<typeof UnclaimedProjectsCommand> {
  static override description = 'Recover details for unclaimed projects created on this machine'

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %>',
      description: 'List locally recorded unclaimed projects',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --project abc123',
      description: 'Show recovery details for one project',
    },
  ]

  static override flags = {
    ...getProjectIdFlag({
      description: 'Project ID to recover',
      semantics: 'specify',
    }),
  }

  static override hiddenAliases: string[] = ['project:unclaimed']

  public async run(): Promise<void> {
    let records: UnclaimedProjectRecord[]
    try {
      records = readUnclaimedProjects()
    } catch (error) {
      this.output.error(
        `Could not read local unclaimed projects: ${
          error instanceof Error ? error.message : String(error)
        } Remove or repair the "unclaimedProjects" entry in your Sanity user config.`,
        {exit: exitCodes.RUNTIME_ERROR},
      )
      return
    }

    const projectId = this.flags.project
    if (projectId) {
      const record = records.find((candidate) => candidate.projectId === projectId)
      if (!record) {
        this.output.error(
          `No local recovery record found for project "${projectId}". Run \`sanity projects unclaimed\` to list recorded projects.`,
          {exit: exitCodes.RUNTIME_ERROR},
        )
        return
      }

      if (isExpired(record)) {
        if (this.removeExpiredProject(record)) {
          this.logExpiredProject(record.projectId)
        }
        return
      }

      const status = await getProjectClaimStatus(record.projectId, record.token)
      if (status === 'claimed') {
        if (this.removeClaimedProject(record)) {
          this.logClaimedProject(record.projectId)
        }
        return
      }
      if (status === 'unknown') {
        this.output.warn(
          `Could not verify whether project "${projectId}" is claimed. Local recovery details were kept. Run this command again to retry.`,
        )
      }

      this.output.log(sectionHeader('Project'))
      const details = [
        ['Project ID', record.projectId],
        ['Dataset', record.dataset],
        ['Created', record.mintedAt],
        ['Claim deadline', record.expiresAt],
      ]
      for (const [label, value] of details) {
        this.output.log(formatKeyValue(label, value, {padTo: 14}))
      }
      const recoveryEntry = `${UNCLAIMED_PROJECTS_CONFIG_KEY}[${JSON.stringify(projectId)}]`
      this.output.log()
      this.output.log(`Recovery file: ${getCliUserConfigPath()}`)
      this.output.log(`Claim link field: ${recoveryEntry}.claimUrl`)
      this.output.log(`Studio token field: ${recoveryEntry}.token`)
      this.output.log()
      return
    }

    const expiredProjectIds: string[] = []
    const activeRecords = records.filter((record) => {
      if (!isExpired(record)) return true
      if (this.removeExpiredProject(record)) {
        expiredProjectIds.push(record.projectId)
      }
      return false
    })
    const checked = await Promise.all(
      activeRecords.map(async (record) => ({
        record,
        status: await getProjectClaimStatus(record.projectId, record.token),
      })),
    )
    records = []
    const claimedProjectIds: string[] = []
    for (const {record, status} of checked) {
      if (status === 'claimed') {
        if (this.removeClaimedProject(record)) {
          claimedProjectIds.push(record.projectId)
        }
        continue
      }
      if (status === 'unknown') {
        this.output.warn(
          `Could not verify whether project "${record.projectId}" is claimed. Local recovery details were kept. Run this command again to retry.`,
        )
      }
      records.push(record)
    }

    if (records.length === 0) {
      if (claimedProjectIds.length > 0 || expiredProjectIds.length > 0) {
        for (const expiredProjectId of expiredProjectIds) {
          this.logExpiredProject(expiredProjectId)
        }
        for (const claimedProjectId of claimedProjectIds) {
          this.logClaimedProject(claimedProjectId)
        }
        return
      }
      this.output.log(
        'No locally recorded unclaimed projects. Create one with `sanity new`, then return here if you need its recovery details.',
      )
      return
    }

    const table = new Table({
      columns: [
        {alignment: 'left', name: 'id', title: 'ID'},
        {alignment: 'left', name: 'dataset', title: 'Dataset'},
        {alignment: 'left', name: 'created', title: 'Created'},
        {alignment: 'left', name: 'claimDeadline', title: 'Claim deadline'},
        {alignment: 'left', name: 'claimUrl', title: 'Claim URL'},
      ],
    })
    for (const record of records) {
      table.addRow({
        claimDeadline: record.expiresAt,
        claimUrl: record.claimUrl,
        created: record.mintedAt,
        dataset: record.dataset,
        id: record.projectId,
      })
    }
    this.output.log(table.render())
    if (claimedProjectIds.length > 0 || expiredProjectIds.length > 0) {
      this.output.log()
      for (const expiredProjectId of expiredProjectIds) {
        this.logExpiredProject(expiredProjectId)
      }
      for (const claimedProjectId of claimedProjectIds) {
        this.logClaimedProject(claimedProjectId)
      }
    }
  }

  private logClaimedProject(projectId: string): void {
    this.output.log(
      `${logSymbols.success} Project "${projectId}" is claimed. Local recovery details removed.`,
    )
  }

  private logExpiredProject(projectId: string): void {
    this.output.log(
      `${logSymbols.success} Project "${projectId}" expired. Local recovery details removed.`,
    )
  }

  private removeClaimedProject(record: UnclaimedProjectRecord): boolean {
    const removed = removeUnclaimedProject(record.projectId, record.claimToken)
    if (!removed) {
      this.output.warn(
        `Project "${record.projectId}" is claimed, but its local recovery details could not be removed. Run this command again to retry.`,
      )
    }
    return removed
  }

  private removeExpiredProject(record: UnclaimedProjectRecord): boolean {
    const removed = removeUnclaimedProject(record.projectId, record.claimToken)
    if (!removed) {
      this.output.warn(
        `Project "${record.projectId}" expired, but its local recovery details could not be removed. Run this command again to retry.`,
      )
    }
    return removed
  }
}
