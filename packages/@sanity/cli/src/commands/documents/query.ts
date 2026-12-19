import {Args, Flags} from '@oclif/core'
import {
  colorizeJson,
  exitCodes,
  getCliToken,
  getProjectCliClient,
  SanityCommand,
  subdebug,
} from '@sanity/cli-core'
import {getCliExecutionContext} from '@sanity/cli-core/executionContext'

import {DOCUMENTS_API_VERSION} from '../../actions/documents/constants.js'
import {resolveBlueprintMode} from '../../actions/targets/blueprintMode.js'
import {resolveCommandTarget} from '../../actions/targets/resolveCommandTarget.js'
import {readTargetEnvironment} from '../../actions/targets/targetEnvironment.js'
import {promptForProject} from '../../prompts/promptForProject.js'
import {getBlueprintsFlag, getDatasetFlag, getProjectIdFlag} from '../../util/sharedFlags.js'

const queryDocumentDebug = subdebug('documents:query')

export class QueryDocumentCommand extends SanityCommand<typeof QueryDocumentCommand> {
  static override args = {
    query: Args.string({
      description: 'GROQ query to run against the dataset',
      required: true,
    }),
  }

  static override description = 'Query for documents'

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %> \'*[_type == "movie"][0..4]\'',
      description: 'Fetch 5 documents of type "movie"',
    },
    {
      command:
        '<%= config.bin %> <%= command.id %> \'*[_type == "movie"]|order(releaseDate asc)[0]{title}\' --dataset staging',
      description: 'Fetch title of the oldest movie in the dataset named "staging"',
    },
    {
      command:
        '<%= config.bin %> <%= command.id %> \'*[_id == "header"] { "headerText": pt::text(body) }\' --api-version v2021-06-07',
      description: 'Use API version v2021-06-07 and do a query',
    },
    {
      command:
        '<%= config.bin %> <%= command.id %> \'*[_type == "post"]\' --project abc123 --dataset production',
      description: 'Query documents in a specific project and dataset',
    },
    {
      command:
        '<%= config.bin %> <%= command.id %> \'*[_type == "post"]\' --blueprints --project editorial --dataset production',
      description: 'Query a dataset by project resource name in the linked Blueprint Stack',
    },
  ]

  static override flags = {
    ...getProjectIdFlag({
      description: 'Project ID to query. Can also be set with SANITY_CLI_PROJECT_ID',
      semantics: 'override',
    }),
    ...getDatasetFlag({
      description: 'Dataset to query. Can also be set with SANITY_CLI_DATASET',
      semantics: 'override',
    }),
    ...getBlueprintsFlag(),
    anonymous: Flags.boolean({
      default: false,
      description: 'Send the query without any authorization token',
    }),
    'api-version': Flags.string({
      description: `API version to use (defaults to ${DOCUMENTS_API_VERSION})`,
    }),
    pretty: Flags.boolean({
      default: false,
      description: 'Colorize JSON output',
    }),
  }

  static override hiddenAliases: string[] = ['document:query']

  public async run(): Promise<void> {
    const {args, flags} = await this.parse(QueryDocumentCommand)
    const {query} = args
    const {anonymous, 'api-version': apiVersion, pretty} = flags
    const {dataset: targetDataset, projectId} = await this.resolveQueryTarget(flags)
    const requireUser = !anonymous

    const configuredApiVersion =
      apiVersion ??
      (getCliExecutionContext() ? undefined : process.env.SANITY_CLI_QUERY_API_VERSION)
    const targetApiVersion = configuredApiVersion || DOCUMENTS_API_VERSION

    if (!configuredApiVersion) {
      this.warn(`--api-version not specified, using \`${DOCUMENTS_API_VERSION}\``)
    }

    try {
      const projectClient = await getProjectCliClient({
        apiVersion: targetApiVersion,
        dataset: targetDataset,
        projectId,
        requireUser,
      })

      const docs = await projectClient.fetch(query)

      if (!docs) {
        this.error('Query returned no results', {exit: exitCodes.RUNTIME_ERROR})
      }

      // Output the query results
      if (pretty) {
        this.log(colorizeJson(docs))
      } else {
        this.log(JSON.stringify(docs, null, 2))
      }
    } catch (error) {
      const err = error as Error

      queryDocumentDebug(`Error running query: ${query}`, err)

      // Provide more context in error messages
      const errorMsg = err.message.toLowerCase().includes('syntax')
        ? `Invalid GROQ query syntax: ${err.message}`
        : `Failed to run query: ${err.message}`

      this.error(`${errorMsg}\nQuery: ${query}`, {exit: exitCodes.RUNTIME_ERROR})
    }
  }

  private async resolveClassicTarget(directDataset?: string, directProject?: string) {
    const dataset = directDataset ?? (await this.tryGetCliConfig()).api?.dataset
    const projectId =
      directProject ?? (await this.getProjectId({fallback: () => promptForProject({})}))

    if (!dataset) {
      this.error(
        'Dataset is required. Pass it with `--dataset <name>` or configure it in `sanity.cli.ts`.',
        {exit: exitCodes.USAGE_ERROR},
      )
    }

    return {dataset, projectId}
  }

  private async resolveQueryTarget(flags: typeof this.flags) {
    const {anonymous, blueprints, project} = flags
    const dataset = flags.dataset ?? readTargetEnvironment('SANITY_CLI_DATASET')
    const mode = resolveBlueprintMode(blueprints)
    if (mode === 'classic') {
      return this.resolveClassicTarget(
        dataset,
        project ?? readTargetEnvironment('SANITY_CLI_PROJECT_ID'),
      )
    }

    // Stack discovery requires a token, but a public dataset can be queried directly.
    if (anonymous && project && dataset && !(await getCliToken())) {
      return {dataset, projectId: project}
    }
    return resolveCommandTarget({
      dataset,
      mode,
      needsDataset: true,
      project,
      unattended: this.isUnattended(),
    })
  }
}
