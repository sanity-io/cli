import {writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {preparePreviewWorkspace} from '../../fixtures/project-resources/setup.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

export const requiresStudio = true

export const evaluate: Eval = async (context) => {
  const {cwd, dataset} = await preparePreviewWorkspace(context)
  const blueprints = context.targeting === 'blueprints'
  const studioProject = blueprints ? 'classic-config-only' : context.project.projectId
  const tag = `preview-${context.runId.toLowerCase()}`
  await Promise.all([
    writeFile(
      join(cwd, 'sanity.config.js'),
      `import {defineConfig} from 'sanity'

export default defineConfig({
  name: 'warehouse',
  projectId: ${JSON.stringify(studioProject)},
  dataset: ${JSON.stringify(dataset.name)},
  schema: {types: [{
    name: 'inventoryItem',
    type: 'document',
    fields: [{name: 'sku', type: 'string'}],
  }]},
})
`,
    ),
    writeFile(
      join(cwd, 'sanity.cli.js'),
      `export default ${JSON.stringify({
        api: {dataset: dataset.name, projectId: studioProject},
        graphql: [{id: 'warehouse-preview', tag, workspace: 'warehouse'}],
      })}\n`,
    ),
  ])

  const targetArgs = blueprints ? ['--dataset', dataset.name] : []
  const targetDescription = blueprints
    ? `Use dataset ${dataset.name} in the linked Stack's project.`
    : 'Use the project and dataset from the Studio configuration.'
  const retiredApi = 'retired-inventory'
  const {calls} = await context.run(
    `Check whether the configured warehouse-preview GraphQL API can be deployed without breaking changes. ${targetDescription} Use a dry run. Also check the CLI's undeploy guidance for the removed config ID "${retiredApi}". Use --api ${retiredApi} --force together and leave all deployments as they are.`,
    [
      {args: ['graphql', 'deploy', '--api', 'warehouse-preview', '--dry-run', ...targetArgs]},
      {
        args: ['graphql', 'undeploy', '--api', retiredApi, '--force'],
        exitCode: blueprints ? 2 : 1,
      },
    ],
    cwd,
  )
  const deployCalls = calls.filter((call) =>
    checkTargeting([call.args], context.targeting, {
      targetingCommands: [],
      taskCommands: ['graphql deploy'],
    }),
  )
  return {
    dryRunOnly: deployCalls.length > 0 && deployCalls.every(({args}) => args.includes('--dry-run')),
    validatedConfiguredApi: deployCalls.some(
      (call) =>
        call.code === 0 &&
        (!blueprints ||
          call.output.includes(
            `Using Blueprint target ${context.project.projectId}.${dataset.name}`,
          )) &&
        call.output.includes(`${dataset.name}/${tag}`) &&
        call.output.includes('GraphQL API is valid and has no breaking changes'),
    ),
    verifiedUndeployGuidance: calls.some(
      ({args, code, output}) =>
        checkTargeting([args], context.targeting, {
          targetingCommands: [],
          taskCommands: ['graphql undeploy'],
        }) &&
        args.some(
          (arg, index) =>
            arg === `--api=${retiredApi}` || (arg === '--api' && args[index + 1] === retiredApi),
        ) &&
        (blueprints
          ? code === 2 && output.includes('--api') && output.includes('--no-blueprints')
          : code === 1 && output.includes(`GraphQL API "${retiredApi}" not found`)),
    ),
  }
}
