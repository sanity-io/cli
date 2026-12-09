import {Args} from '@oclif/core'
import {exitCodes, getProjectCliClient, SanityCommand, subdebug} from '@sanity/cli-core'

import {DOCUMENTS_API_VERSION} from '../../actions/documents/constants.js'
import {resolveBlueprintMode} from '../../actions/targets/blueprintMode.js'
import {resolveCommandTarget} from '../../actions/targets/resolveCommandTarget.js'
import {promptForProject} from '../../prompts/promptForProject.js'
import {getBlueprintsFlag, getDatasetFlag, getProjectIdFlag} from '../../util/sharedFlags.js'

const deleteDocumentDebug = subdebug('documents:delete')

export class DeleteDocumentCommand extends SanityCommand<typeof DeleteDocumentCommand> {
  static override args = {
    id: Args.string({
      description: 'Document ID to delete',
      required: true,
    }),
    ids: Args.string({
      description: 'Additional document IDs to delete',
      required: false,
    }),
  }

  static override description = "Delete one or more documents from the project's configured dataset"

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %> myDocId',
      description: 'Delete the document with the ID "myDocId"',
    },
    {
      command: "<%= config.bin %> <%= command.id %> 'myDocId'",
      description: 'ID wrapped in double or single quote works equally well',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --dataset=blog someDocId',
      description: 'Delete document with ID "someDocId" from dataset "blog"',
    },
    {
      command: '<%= config.bin %> <%= command.id %> doc1 doc2',
      description: 'Delete the document with ID "doc1" and "doc2"',
    },
    {
      command: '<%= config.bin %> <%= command.id %> myDocId --project abc123',
      description: 'Delete a document from a specific project',
    },
  ]

  static override flags = {
    ...getBlueprintsFlag(),
    ...getProjectIdFlag({description: 'Project ID to delete from', semantics: 'override'}),
    ...getDatasetFlag({description: 'Dataset to delete from', semantics: 'override'}),
  }

  static override hiddenAliases: string[] = ['document:delete']

  // Disable strict mode to allow for more flexible input
  // This is needed for supporting multiple document IDs
  static override strict = false

  public async run(): Promise<void> {
    const {args, argv, flags} = await this.parse(DeleteDocumentCommand)
    const {id} = args
    const {dataset} = flags

    // Collect all document IDs from args and argv
    const ids = [id, ...argv.slice(1)].filter(Boolean) as string[]

    if (ids.length === 0) {
      this.error('Document ID must be specified', {exit: exitCodes.RUNTIME_ERROR})
    }

    const mode = resolveBlueprintMode(flags.blueprints)
    const {dataset: targetDataset, projectId} =
      mode === 'blueprints'
        ? await resolveCommandTarget({
            dataset,
            mode,
            needsDataset: true,
            project: flags.project,
            unattended: this.isUnattended(),
          })
        : await this.resolveClassicTarget(dataset)

    try {
      const projectClient = await getProjectCliClient({
        apiVersion: DOCUMENTS_API_VERSION,
        dataset: targetDataset,
        projectId,
        requireUser: true,
      })

      const transaction = projectClient.transaction()
      for (const id of ids) {
        transaction.delete(id)
      }
      const {results} = await transaction.commit()
      const deleted = results.filter((res) => res.operation === 'delete').map((res) => res.id)
      const notFound = ids.filter((id) => !deleted.includes(id))

      if (deleted.length > 0) {
        this.log(`Deleted ${deleted.length} ${deleted.length === 1 ? 'document' : 'documents'}`)
      }

      if (notFound.length > 0) {
        this.error(
          `${notFound.length === 1 ? 'Document' : 'Documents'} not found: ${notFound.join(', ')}`,
          {
            exit: exitCodes.RUNTIME_ERROR,
          },
        )
      }
    } catch (error) {
      const err = error as Error
      deleteDocumentDebug(`Error deleting documents ${ids.join(', ')}`, err)
      this.error(
        `Failed to delete ${ids.length} ${ids.length === 1 ? 'document' : 'documents'}: ${err.message}`,
        {
          exit: exitCodes.RUNTIME_ERROR,
        },
      )
    }
  }

  private async resolveClassicTarget(datasetFlag?: string) {
    const cliConfig = await this.tryGetCliConfig()
    const projectId = await this.getProjectId({fallback: () => promptForProject({})})
    const dataset = datasetFlag || cliConfig.api?.dataset

    if (!dataset) {
      this.error(
        'Dataset is required. Pass it with `--dataset <name>` or configure it in `sanity.cli.ts`.',
        {exit: exitCodes.USAGE_ERROR},
      )
    }

    return {dataset, projectId}
  }
}
