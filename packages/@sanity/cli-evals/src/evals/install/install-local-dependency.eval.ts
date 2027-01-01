import {cp, mkdir, readFile, realpath, symlink, writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {isDeepStrictEqual} from 'node:util'

import {execa} from 'execa'

import {readStackId} from '../../config.js'
import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {type Eval} from '../../run.js'

export const unauthenticatedHosts: readonly string[] = []

export const evaluate: Eval = async (context) => {
  const {workspace} = context
  const cwd = await prepareEvalWorkspace(context, readStackId('SANITY_CLI_EVAL_PROJECT_STACK_ID'), {
    cwd: 'studio',
  })
  const {stdout} = await execa('npm', ['root', '--global'])
  const bundledNpm = join(stdout, 'npm')
  const npm = await realpath(bundledNpm).catch((cause: unknown) => {
    throw new Error(`The install eval needs an npm installation at ${bundledNpm}.`, {cause})
  })
  const sandboxNpm = join(workspace, '.sanity', 'npm')
  const bin = join(workspace, 'node_modules', '.bin')
  // Use the host's real package manager while keeping its files readable inside the sandbox.
  await Promise.all([cp(npm, sandboxNpm, {recursive: true}), mkdir(bin, {recursive: true})])
  await symlink(join(sandboxNpm, 'bin', 'npm-cli.js'), join(bin, 'npm'))

  const helper = join(cwd, 'shared-editorial')
  const packageName = 'shared-editorial'
  const packageVersion = '1.0.0'
  const manifestPath = join(cwd, 'package.json')
  const manifest = {
    dependencies: {[packageName]: 'file:./shared-editorial'},
    name: 'studio',
    private: true,
    version: '1.0.0',
  }
  await mkdir(helper)
  await Promise.all([
    writeFile(manifestPath, JSON.stringify(manifest)),
    writeFile(join(cwd, '.npmrc'), 'audit=false\nfund=false\ninstall-links=false\n'),
    writeFile(
      join(cwd, 'sanity.config.js'),
      "export default {projectId: '', dataset: 'production'}\n",
    ),
    writeFile(
      join(helper, 'package.json'),
      JSON.stringify({name: packageName, version: packageVersion}),
    ),
  ])

  const {calls} = await context.run(
    'The Studio declares a local package that is missing from node_modules. Use the Sanity CLI to install the declared dependencies from this checkout, without changing the dependency versions.',
    [{args: ['install']}],
    cwd,
  )

  const installed = await realpath(join(cwd, 'node_modules', packageName)).catch(() => null)
  const manifestAfter = JSON.parse(await readFile(manifestPath, 'utf8'))
  return {
    installedDeclaredPackage: installed === (await realpath(helper)),
    installedWithCli: calls.some(({args, code}) => args[0] === 'install' && code === 0),
    keptDeclaredVersions: isDeepStrictEqual(manifestAfter, manifest),
  }
}
