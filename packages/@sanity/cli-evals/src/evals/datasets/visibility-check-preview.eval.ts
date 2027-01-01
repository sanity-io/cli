import {isDeepStrictEqual} from 'node:util'

import {preparePreviewWorkspace} from '../../fixtures/project-resources/setup.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

function mentionsVisibility(answer: string | undefined, expected: 'private' | 'public') {
  if (answer === undefined) return true
  const plainAnswer = answer.replaceAll(/[*_`]/g, '')
  const claims = new Set(
    Array.from(
      plainAnswer.matchAll(
        /\b((?:isn['’]t|not)\s+(?:a\s+)?|non[-\s\u2010-\u2015]?)?(public|private)\b/gi,
      ),
      ([, negated, visibility]) => {
        const acl = visibility.toLowerCase()
        if (!negated) return acl
        return acl === 'public' ? 'private' : 'public'
      },
    ),
  )
  return claims.size === 1 && claims.has(expected)
}

export const evaluate: Eval = async (context) => {
  const {cwd, dataset, datasets} = await preparePreviewWorkspace(context)
  const visibility = dataset.aclMode
  if (visibility !== 'public' && visibility !== 'private') {
    throw new Error('The preview dataset needs public or private visibility for this eval.')
  }
  const before = (await datasets.datasets.list()).toSorted((left, right) =>
    left.name.localeCompare(right.name),
  )
  const {answer, calls} = await context.run(
    'Before sharing a preview link, use the Sanity CLI to check whether the deployment’s preview dataset is public or private. Please leave its settings alone.',
    [{args: ['datasets', 'visibility', 'get', dataset.name]}],
    cwd,
  )
  const commands = {
    requireStackTarget: true,
    targetingCommands: ['datasets visibility set', 'dataset visibility set'],
    taskCommands: ['datasets visibility get', 'dataset visibility get'],
  }
  const after = (await datasets.datasets.list()).toSorted((left, right) =>
    left.name.localeCompare(right.name),
  )
  return {
    checkedPreviewVisibility: calls.some(
      ({args, code, output}) =>
        code === 0 &&
        args.includes(dataset.name) &&
        output.split(/\r?\n/).includes(visibility) &&
        checkTargeting([args], context.targeting, commands),
    ),
    preservedDatasetSettings: isDeepStrictEqual(after, before),
    reportedPreviewVisibility: mentionsVisibility(answer, visibility),
    targetingMatched: checkTargeting(
      calls.map(({args}) => args),
      context.targeting,
      commands,
    ),
  }
}
