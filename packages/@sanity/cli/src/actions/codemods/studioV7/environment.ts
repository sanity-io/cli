import {access} from 'node:fs/promises'
import path from 'node:path'

/** Same default as the `injectEnvVariables` prerun hook, which loads the `.env` files for a command. */
function activeMode(): string {
  return (
    process.env.SANITY_ACTIVE_ENV ||
    (process.env.NODE_ENV === 'production' ? 'production' : 'development')
  )
}

const modeFiles = (mode: string) => [`.env.${mode}`, `.env.${mode}.local`]

async function existing(workDir: string, names: string[]): Promise<string[]> {
  const present = await Promise.all(
    names.map((name) =>
      access(path.join(workDir, name)).then(
        () => true,
        () => false,
      ),
    ),
  )
  return names.filter((_, index) => present[index])
}

/**
 * A warning for when the studio config was loaded with different `.env` files than `sanity build`
 * reads. A project, dataset or workspace set from an environment variable can then differ from the
 * deployed studio's, so what the codemod checked covers only the loaded values.
 */
export async function productionEnvironmentNotice(workDir: string): Promise<string | undefined> {
  const mode = activeMode()
  if (mode === 'production') return undefined

  const differing = await existing(workDir, [...modeFiles(mode), ...modeFiles('production')])
  if (differing.length === 0) return undefined

  return `The studio config was loaded in \`${mode}\` mode, but \`sanity build\` loads it in \`production\` mode, and these env files apply to only one of them: ${differing.join(', ')}. If the config reads a project, dataset or workspace from an environment variable, the deployed studio may use different ones than the codemod checked. Rerun with SANITY_ACTIVE_ENV=production to check those too.`
}
