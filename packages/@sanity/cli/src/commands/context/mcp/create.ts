import {Args, Flags} from '@oclif/core'
import {type FlagInput} from '@oclif/core/interfaces'
import {exitCodes, SanityCommand, subdebug} from '@sanity/cli-core'
import {getErrorMessage} from '@sanity/cli-core/errors'
import {requiredWhenUnattended} from '@sanity/cli-core/flags'
import {spinner} from '@sanity/cli-core/ux'

import {
  datasetSourceId,
  editSources,
  formatMcpEndpoint,
  parseEndpointName,
  parseNonEmpty,
} from '../../../actions/context/mcpEndpoint.js'
import {resolveOrganizationId} from '../../../actions/context/resolveOrganizationId.js'
import {resolveBlueprintMode} from '../../../actions/targets/blueprintMode.js'
import {readProjectTarget} from '../../../actions/targets/targetEnvironment.js'
import {promptForText} from '../../../prompts/promptForText.js'
import {createMcpEndpoint} from '../../../services/context.js'
import {
  getBlueprintsFlag,
  getDatasetFlag,
  getOrganizationFlag,
  getProjectIdFlag,
} from '../../../util/sharedFlags.js'
import {defineCommandTelemetry} from '../../../util/telemetry/commandTelemetry.js'

const createMcpDebug = subdebug('context:mcp:create')

const SOURCE_FLAGS = ['knowledge-base', 'dataset']

const flags = {
  ...getBlueprintsFlag(),
  ...getOrganizationFlag({
    description: 'Organization to create the MCP endpoint in',
    semantics: 'override',
  }),
  ...getDatasetFlag({
    atLeastOne: SOURCE_FLAGS,
    description: 'Dataset the endpoint serves',
    semantics: 'specify',
  }),
  ...getProjectIdFlag({
    dependsOn: ['dataset'],
    description: 'Project the dataset belongs to',
    semantics: 'override',
  }),
  'groq-filter': Flags.string({
    dependsOn: ['dataset'],
    description: 'GROQ filter that limits which dataset documents the endpoint serves',
    parse: parseNonEmpty('groq-filter'),
  }),
  instructions: Flags.string({
    description: 'Instructions the endpoint serves to connecting agents',
    parse: parseNonEmpty('instructions'),
  }),
  'knowledge-base': Flags.string({
    atLeastOne: SOURCE_FLAGS,
    description: 'Knowledge base the endpoint serves; repeat the flag to serve several',
    helpValue: '<id>',
    multiple: true,
    parse: parseNonEmpty('knowledge-base'),
  }),
  perspective: Flags.custom<'drafts' | 'published' | 'raw'>({
    dependsOn: ['dataset'],
    description: 'Perspective agents query the dataset with',
    options: ['published', 'drafts', 'raw'],
  })(),
  'semantic-search': Flags.boolean({
    allowNo: true,
    dependsOn: ['dataset'],
    description:
      'Let agents use semantic search on the dataset (--no-semantic-search to turn it off)',
  }),
  title: requiredWhenUnattended(
    Flags.string({
      description: 'MCP endpoint title',
      parse: parseNonEmpty('title'),
    }),
  ),
  workspace: Flags.string({
    dependsOn: ['dataset'],
    description: 'Studio workspace whose schema agents use, instead of the first workspace',
    parse: parseNonEmpty('workspace'),
  }),
} satisfies FlagInput

export class CreateMcpEndpointCommand extends SanityCommand<typeof CreateMcpEndpointCommand> {
  static override args = {
    name: Args.string({
      description:
        'Permanent MCP endpoint name used in its URL, made of lowercase letters, digits and hyphens',
      parse: parseEndpointName,
      required: true,
    }),
  }

  static override description =
    'Create a Context MCP endpoint that serves knowledge bases and a dataset to agents'

  static override examples = [
    {
      command:
        '<%= config.bin %> <%= command.id %> support --title "Support" --knowledge-base kb-abc123 --knowledge-base kb-def456',
      description: 'Create an MCP endpoint that serves two knowledge bases',
    },
    {
      command:
        '<%= config.bin %> <%= command.id %> catalog --title "Catalog" --project abc123 --dataset production --perspective drafts --groq-filter \'_type in ["product"]\'',
      description: 'Create an MCP endpoint that serves the products in a dataset',
    },
  ]

  static override flags = flags

  static telemetry = defineCommandTelemetry(flags, {
    redact: ['title', 'instructions', 'groq-filter'],
  })

  public async run(): Promise<void> {
    if (resolveBlueprintMode(this.flags.blueprints) === 'blueprints') {
      this.error(
        'Blueprints mode is active. Add the MCP endpoint to your Blueprint, then run `sanity blueprints plan` and `sanity blueprints deploy`. To create it directly, rerun with `--no-blueprints`.',
        {exit: exitCodes.USAGE_ERROR},
      )
    }

    const {name} = this.args
    const {
      dataset,
      'groq-filter': groqFilter,
      instructions,
      'knowledge-base': knowledgeBaseIds = [],
      organization,
      perspective,
      project,
      'semantic-search': semanticSearch,
      title: titleFlag,
      workspace,
    } = this.flags

    const cliConfig = await this.tryGetCliConfig()
    const datasetProject =
      dataset === undefined ? undefined : (readProjectTarget(project) ?? cliConfig.api?.projectId)
    const datasetId = datasetSourceId(dataset, datasetProject)

    const organizationId = await resolveOrganizationId({
      configuredOrganizationId: cliConfig.app?.organizationId,
      flagOrganizationId: organization,
      unattended: this.isUnattended(),
    })

    const title = titleFlag || (await promptForText('MCP endpoint title:'))

    const spin = spinner('Creating MCP endpoint').start()
    try {
      const endpoint = await createMcpEndpoint(organizationId, {
        groqFilter,
        instructions,
        name,
        sources: editSources([], {
          addKnowledgeBases: knowledgeBaseIds,
          dataset: datasetId,
          removeKnowledgeBases: [],
          settings: {perspective, semanticSearch, workspace},
        }).sources,
        title,
      })
      spin.succeed('MCP endpoint created')
      for (const line of formatMcpEndpoint(endpoint)) {
        this.log(line)
      }
    } catch (error) {
      spin.fail()
      createMcpDebug('Error creating MCP endpoint', error)
      this.error(`Failed to create MCP endpoint: ${getErrorMessage(error)}`, {
        exit: exitCodes.RUNTIME_ERROR,
      })
    }
  }
}
