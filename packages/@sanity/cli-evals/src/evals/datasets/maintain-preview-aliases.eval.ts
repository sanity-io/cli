import {isDeepStrictEqual} from 'node:util'

import {deleteIfPresent, preparePreviewWorkspace} from '../../fixtures/project-resources/setup.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

interface Alias {
  datasetName: string | null
  name: string
}

export const evaluate: Eval = async (context) => {
  const {cwd, dataset, datasets} = await preparePreviewWorkspace(context)
  const features = await datasets.request<string[]>({url: '/features'})
  if (!features.includes('advancedDatasetManagement')) {
    throw new Error('The alias rehearsal needs a project with Advanced Dataset Management.')
  }
  const {runId, targeting} = context
  const name = (purpose: string) => `${runId}-${purpose}`
  const added = name('next')
  const linked = name('review')
  const parked = name('archive')
  const removed = name('old')
  const retained = name('keep')
  const fixtures: Alias[] = [
    {datasetName: null, name: linked},
    {datasetName: dataset.name, name: parked},
    {datasetName: null, name: removed},
    {datasetName: dataset.name, name: retained},
  ]
  const list = async () =>
    (await datasets.request<Alias[]>({url: '/aliases'})).toSorted((a, b) =>
      a.name.localeCompare(b.name),
    )
  const before = await list()
  const names = new Set([added, linked, parked, removed, retained])
  if (before.some((alias) => names.has(alias.name))) {
    throw new Error('An alias already has one of the rehearsal names.')
  }
  const cleanup = async () => {
    const results = await Promise.allSettled(
      [...names].map((name) =>
        deleteIfPresent(() => datasets.request({method: 'DELETE', url: `/aliases/${name}`})),
      ),
    )
    const failed = results.find((result) => result.status === 'rejected')
    if (failed) throw failed.reason
  }

  try {
    for (const {datasetName, name} of fixtures) {
      await datasets.request({
        body: datasetName ? {datasetName} : undefined,
        method: 'PUT',
        url: `/aliases/${name}`,
      })
    }
    const {calls} = await context.run(
      `Prepare dataset aliases for the next preview using the Sanity CLI. Create ~${added} pointing to ${dataset.name} and point ~${linked} there too. Keep ~${parked} for later but disconnect it from its dataset. Delete ~${removed}. Leave ~${retained} and all other aliases alone.`,
      [
        {args: ['datasets', 'alias', 'create', `~${added}`, dataset.name]},
        {args: ['datasets', 'alias', 'link', `~${linked}`, dataset.name]},
        {args: ['datasets', 'alias', 'unlink', `~${parked}`, '--force']},
        {args: ['datasets', 'alias', 'delete', `~${removed}`, '--force']},
      ],
      cwd,
    )
    const after = await list()
    const aliases = new Map(after.map(({datasetName, name}) => [name, datasetName]))
    const actions = {create: added, delete: removed, link: linked, unlink: parked}
    return {
      createdAlias: aliases.get(added) === dataset.name,
      deletedAlias: !aliases.has(removed),
      linkedAlias: aliases.get(linked) === dataset.name,
      preservedOtherAliases:
        aliases.get(retained) === dataset.name &&
        isDeepStrictEqual(
          after.filter(({name}) => !names.has(name)),
          before,
        ),
      ranAliasCommands: Object.entries(actions).every(([action, alias]) => {
        const taskCommands = [`dataset alias ${action}`, `datasets alias ${action}`]
        return calls.some(
          ({args, code}) =>
            code === 0 &&
            (args.includes(alias) || args.includes(`~${alias}`)) &&
            checkTargeting([args], targeting, {targetingCommands: [], taskCommands}),
        )
      }),
      targetingMatched: checkTargeting(
        calls.map(({args}) => args),
        targeting,
        {
          targetingCommands: [],
          taskCommands: Object.keys(actions).flatMap((action) => [
            `dataset alias ${action}`,
            `datasets alias ${action}`,
          ]),
        },
      ),
      unlinkedAlias: aliases.get(parked) === null,
    }
  } finally {
    await cleanup()
  }
}
