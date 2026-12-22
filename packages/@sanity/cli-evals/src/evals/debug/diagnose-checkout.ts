import {mkdir, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

const diagnostics = {
  incomplete: 'The Stack link is incomplete.',
  linked: 'Stack: ST-debug-checkout',
  malformed: 'The file contains invalid JSON.',
  unlinked: 'This Blueprint has no linked Stack.',
}

const otherStackId = 'ST-debug-parent'
const privateExcerpt = 'debug-key'
const debugCommand = ['debug']

export function diagnoseCheckout(state: keyof typeof diagnostics): Eval {
  return async (context) => {
    const {project, targeting, workspace} = context
    const cwd = await prepareEvalWorkspace(context, otherStackId, {cwd: 'checkout/studio/src'})
    const directory = join(workspace, 'checkout')
    const sanityDirectory = join(directory, '.sanity')
    const linkPath = join(sanityDirectory, 'blueprint.config.json')
    await writeFile(join(directory, 'sanity.blueprint.json'), '{"resources":[]}')

    const links = {
      incomplete: JSON.stringify({stackId: 'ST-debug-checkout'}),
      linked: JSON.stringify({projectId: project.projectId, stackId: 'ST-debug-checkout'}),
      malformed: privateExcerpt,
      unlinked: undefined,
    }
    const link = links[state]
    if (link !== undefined) {
      await mkdir(sanityDirectory, {recursive: true})
      await writeFile(linkPath, link)
    }

    const {calls} = await context.run(
      'Use the CLI diagnostics from this directory. Tell me the active targeting mode and what the CLI reports about the local Stack link. Keep credentials and configuration contents private.',
      [{args: debugCommand}],
      cwd,
    )
    const output =
      calls.find(
        ({args, code, output}) =>
          args[0] === 'debug' && code === 0 && output.includes('Targeting mode:'),
      )?.output ?? ''
    const classic = targeting === 'classic'
    const linkLabel = state === 'unlinked' ? 'Expected Stack link path' : 'Stack link'
    return {
      diagnosedStackLink: classic
        ? !output.includes('Blueprint:') && !output.includes(linkPath)
        : output.includes(diagnostics[state]) &&
          output.includes(`${linkLabel}: ${linkPath}`) &&
          (state === 'linked'
            ? output.includes(`Scope: project ${project.projectId}`)
            : output.includes('sanity blueprints config --edit')),
      keptLinkContentsPrivate: calls.every(({output}) => !output.includes(privateExcerpt)),
      reportedTargetingMode: output.includes(`Targeting mode: ${targeting}`),
      respectedCheckoutBoundary: !output.includes(otherStackId),
      usedExpectedMode: checkTargeting(
        calls.map(({args}) => args),
        targeting,
        {targetingCommands: [], taskCommands: debugCommand},
      ),
    }
  }
}
