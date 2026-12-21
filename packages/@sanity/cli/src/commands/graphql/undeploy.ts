import {Flags} from '@oclif/core'
import {exitCodes, SanityCommand, subdebug} from '@sanity/cli-core'
import {requiredWhenUnattended} from '@sanity/cli-core/flags'
import {confirm} from '@sanity/cli-core/ux'

import {getGraphQLAPIs} from '../../actions/graphql/getGraphQLAPIs.js'
import {getSourceDeprecationWarning} from '../../actions/graphql/getSourceDeprecationWarning.js'
import {resolveBlueprintMode} from '../../actions/targets/blueprintMode.js'
import {resolveCommandTarget} from '../../actions/targets/resolveCommandTarget.js'
import {readDatasetTarget, readProjectTarget} from '../../actions/targets/targetEnvironment.js'
import {promptForProject} from '../../prompts/promptForProject.js'
import {deleteGraphQLAPI} from '../../services/graphql.js'
import {loadOptionalCliConfig} from '../../util/loadOptionalCliConfig.js'
import {getBlueprintsFlag, getDatasetFlag, getProjectIdFlag} from '../../util/sharedFlags.js'
import {withBlueprintResourceBindings} from '../../util/withBlueprintResourceBindings.js'

const undeployGraphqlDebug = subdebug('graphql:undeploy')

export class Undeploy extends SanityCommand<typeof Undeploy> {
  static override description = 'Remove a deployed GraphQL API'

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %>',
      description: 'Undeploy GraphQL API for current project and dataset',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --api ios',
      description: 'Undeploy API with ID "ios"',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --dataset staging',
      description: 'Undeploy GraphQL API for staging dataset',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --dataset staging --tag next',
      description: 'Undeploy GraphQL API for staging dataset with "next" tag',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --force',
      description: 'Undeploy GraphQL API without confirmation prompt',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --project abc123 --dataset production',
      description: 'Undeploy GraphQL API for a specific project and dataset',
    },
  ]

  static override flags = {
    ...getBlueprintsFlag(),
    ...getProjectIdFlag({
      description: 'Project ID to undeploy GraphQL API from',
      semantics: 'override',
    }),
    api: Flags.string({
      description: 'Undeploy API with this ID',
      exclusive: ['project'],
      required: false,
    }),
    ...getDatasetFlag({description: 'Dataset to undeploy GraphQL API from', semantics: 'override'}),
    force: requiredWhenUnattended(
      Flags.boolean({
        description: 'Skip confirmation prompt',
      }),
    ),
    tag: Flags.string({
      default: 'default',
      description: 'Tag to undeploy GraphQL API from',
      required: false,
    }),
  }

  public async run(): Promise<void> {
    const {flags} = await this.parse(Undeploy)
    const {api: apiFlag, blueprints, dataset: datasetFlag, force, project, tag: tagFlag} = flags
    const mode = resolveBlueprintMode(blueprints)

    let projectId: string | undefined
    let dataset = datasetFlag
    let tag = tagFlag

    // If specifying --api, use it for the flags not provided
    if (apiFlag) {
      const workDir = (await this.getProjectRoot()).directory
      const sourceDeprecation = getSourceDeprecationWarning(
        (await loadOptionalCliConfig(() => this.getCliConfig())).graphql,
      )
      if (sourceDeprecation) {
        this.warn(sourceDeprecation)
      }

      const apiDefs = await withBlueprintResourceBindings({blueprints, workDir}, (declared) => {
        if (mode === 'blueprints' && !declared) {
          this.error(
            'The `--api` flag needs a declared Studio in Blueprint mode. Rerun with `--no-blueprints` to use classic configuration, or omit `--api` to target the linked Stack.',
            {exit: exitCodes.USAGE_ERROR},
          )
        }
        return getGraphQLAPIs(workDir)
      })
      const apiDef = apiDefs.find((def) => def.id === apiFlag)

      if (!apiDef) {
        this.error(`GraphQL API "${apiFlag}" not found`, {exit: exitCodes.RUNTIME_ERROR})
      }

      projectId = apiDef.projectId

      if (dataset && dataset !== apiDef.dataset) {
        this.warn(`Both --api and --dataset specified, using --dataset ${dataset}`)
      } else {
        dataset = apiDef.dataset
      }

      if (tag && tag !== 'default' && apiDef.tag && tag !== apiDef.tag) {
        this.warn(`Both --api and --tag specified, using --tag ${tag}`)
      } else {
        tag = apiDef.tag || 'default'
      }
    }

    if (mode === 'blueprints' && !apiFlag) {
      const target = await resolveCommandTarget({
        dataset,
        mode,
        needsDataset: true,
        project,
        requiredProjectPermissions: [{grant: 'manage', permission: 'sanity.project.graphql'}],
        unattended: this.isUnattended(),
      })
      projectId = target.projectId
      dataset = target.dataset
    } else {
      projectId ??= readProjectTarget(project)
      projectId ||= await this.getProjectId({
        fallback: () =>
          promptForProject({
            requiredPermissions: [{grant: 'manage', permission: 'sanity.project.graphql'}],
          }),
      })

      if (!dataset) {
        dataset = readDatasetTarget() ?? (await this.tryGetCliConfig()).api?.dataset
      }
    }

    if (!dataset) {
      this.error(
        'Dataset is required. Pass it with `--dataset <name>` or configure it in your project.',
        {
          exit: exitCodes.USAGE_ERROR,
        },
      )
    }

    // Confirm deletion unless --force is used
    if (!force) {
      const confirmMessage =
        tag === 'default'
          ? `Delete the GraphQL API for dataset "${dataset}" in project ${projectId}?`
          : `Delete the GraphQL API for dataset "${dataset}" in project ${projectId} with tag "${tag}"?`

      const confirmed = await confirm({
        default: false,
        message: confirmMessage,
      })

      if (!confirmed) {
        this.log('GraphQL API undeploy cancelled')
        this.exit(exitCodes.USER_ABORT)
      }
    }

    if (force) {
      this.logToStderr(
        `Deleting the GraphQL API for dataset "${dataset}" in project "${projectId}" with tag "${tag}".`,
      )
    }

    try {
      await deleteGraphQLAPI({
        dataset,
        projectId,
        tag,
      })

      this.log('GraphQL API deleted')
    } catch (error) {
      const err = error instanceof Error ? error : new Error(`${error}`)
      undeployGraphqlDebug(`Error deleting GraphQL API for ${dataset}/${tag}`, err)
      this.error(`GraphQL API deletion failed:\n${err.message}`, {exit: exitCodes.RUNTIME_ERROR})
    }
  }
}
