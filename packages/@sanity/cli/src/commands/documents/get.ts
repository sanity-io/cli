import {Args, Flags} from '@oclif/core'
import {
  colorizeJson,
  exitCodes,
  getProjectCliClient,
  SanityCommand,
  subdebug,
} from '@sanity/cli-core'

import {DOCUMENTS_API_VERSION} from '../../actions/documents/constants.js'
import {resolveBlueprintMode} from '../../actions/targets/blueprintMode.js'
import {resolveCommandTarget} from '../../actions/targets/resolveCommandTarget.js'
import {promptForProject} from '../../prompts/promptForProject.js'
import {getBlueprintsFlag, getDatasetFlag, getProjectIdFlag} from '../../util/sharedFlags.js'

const getDocumentDebug = subdebug('documents:get')

export class GetDocumentCommand extends SanityCommand<typeof GetDocumentCommand> {
  static override args = {
    documentId: Args.string({
      description: 'Document ID to retrieve',
      required: true,
    }),
  }

  static override description = 'Get and print a document by ID'

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %> myDocId',
      description: 'Get the document with ID "myDocId"',
    },
    {
      command: '<%= config.bin %> <%= command.id %> myDocId --pretty',
      description: 'Get document with colorized JSON output',
    },
    {
      command: '<%= config.bin %> <%= command.id %> myDocId --dataset production',
      description: 'Get document from a specific dataset',
    },
    {
      command: '<%= config.bin %> <%= command.id %> myDocId --project abc123',
      description: 'Get a document from a specific project',
    },
  ]

  static override flags = {
    ...getProjectIdFlag({
      description: 'Project ID to get document from',
      semantics: 'override',
    }),
    ...getDatasetFlag({description: 'Dataset to get document from', semantics: 'override'}),
    ...getBlueprintsFlag(),
    pretty: Flags.boolean({
      default: false,
      description: 'Colorize JSON output',
    }),
  }

  static override hiddenAliases: string[] = ['document:get']

  public async run(): Promise<void> {
    const {args, flags} = await this.parse(GetDocumentCommand)
    const {documentId} = args
    const {dataset, pretty} = flags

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

      const doc = await projectClient.getDocument(documentId)

      if (!doc) {
        this.error(`Document "${documentId}" not found in dataset "${targetDataset}"`, {
          exit: exitCodes.RUNTIME_ERROR,
        })
      }

      // Output the document
      if (pretty) {
        this.log(colorizeJson(doc))
      } else {
        this.log(JSON.stringify(doc, null, 2))
      }
    } catch (error) {
      const err = error as Error

      getDocumentDebug(`Error fetching document ${documentId}`, err)
      this.error(`Failed to fetch document: ${err.message}`, {exit: exitCodes.RUNTIME_ERROR})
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
