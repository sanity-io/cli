import {mkdir, readFile, symlink} from 'node:fs/promises'
import {join} from 'node:path'

export async function getStudioPackageSpecs(root: string) {
  const fixture = join(root, 'fixtures', 'basic-studio')
  const {dependencies}: {dependencies: Record<string, string>} = JSON.parse(
    await readFile(join(fixture, 'package.json'), 'utf8'),
  )
  return Promise.all(
    Object.keys(dependencies).map(async (name) => {
      const {version}: {version: string} = JSON.parse(
        await readFile(join(fixture, 'node_modules', name, 'package.json'), 'utf8'),
      )
      return `${name}@${version}`
    }),
  ).catch((error: unknown) => {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      throw new Error('Missing basic-studio dependencies. Run pnpm install and retry.', {
        cause: error,
      })
    }
    throw error
  })
}

export async function linkStudioDependencies(workspace: string, toolchain: string) {
  await mkdir(workspace, {recursive: true})
  await symlink(join(toolchain, 'node_modules'), join(workspace, 'node_modules'), 'junction')
}
