import {constants as fsConstants} from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import {styleText} from 'node:util'

import {Output, subdebug} from '@sanity/cli-core'
import {spinner} from '@sanity/cli-core/ux'
import {toAppSlug} from '@sanity/workbench-cli/init'
import {up as packageUp} from 'empathic/package'
import deburr from 'lodash-es/deburr.js'

import {copy} from '../../util/copy.js'
import {resolveLatestVersions} from '../../util/resolveLatestVersions.js'
import {createAppCliConfig} from './createAppCliConfig.js'
import {createCliConfig} from './createCliConfig.js'
import {createMediaLibraryCliConfig} from './createMediaLibraryCliConfig.js'
import {createPackageManifest} from './createPackageManifest.js'
import {createStudioConfig, type GenerateConfigOptions} from './createStudioConfig.js'
import {determineAppTemplate} from './determineAppTemplate.js'
import {determineMediaLibraryTemplate} from './determineMediaLibraryTemplate.js'
import {processTemplate} from './processTemplate.js'
import {sdkAppDependencies} from './sdkAppDependencies.js'
import {studioDependencies} from './studioDependencies.js'
import templates from './templates/index.js'
import {type ProjectTemplate} from './types.js'
import {updateInitialTemplateMetadata} from './updateInitialTemplateMetadata.js'

const debug = subdebug('init:bootstrapRemoteTemplate')

interface BootstrapLocalOptions {
  output: Output
  outputPath: string
  packageName: string
  templateName: string
  useTypeScript: boolean
  variables: GenerateConfigOptions['variables']

  overwriteFiles?: boolean
}

export async function bootstrapLocalTemplate(
  opts: BootstrapLocalOptions,
): Promise<ProjectTemplate> {
  const {output, outputPath, packageName, templateName, useTypeScript, variables} = opts
  // Templates ship next to the nearest package.json: @sanity/cli's own, or the
  // one create-sanity writes next to its bundled copy of this code.
  const packageJsonPath = packageUp({cwd: import.meta.dirname})
  if (!packageJsonPath) throw new Error('Could not find the Sanity CLI templates')
  const templatesDir = path.join(path.dirname(packageJsonPath), 'templates')
  const sourceDir = path.join(templatesDir, templateName)
  const sharedDir = path.join(templatesDir, 'shared')
  const isAppTemplate = determineAppTemplate(templateName)
  const isMediaLibraryTemplate = determineMediaLibraryTemplate(templateName)
  // Media Library config apps bring their own dependency set: neither the
  // SDK-app base nor the studio base applies (see templates/mediaLibraryConfig.ts).
  const baseDependencies = isAppTemplate
    ? sdkAppDependencies
    : isMediaLibraryTemplate
      ? {dependencies: {}, devDependencies: {}}
      : studioDependencies

  // Check that we have a template info file (dependencies, plugins etc)
  const template = templates[templateName]
  if (!template) {
    throw new Error(`Template "${templateName}" not defined`)
  }

  // Copy template files
  debug('Copying files from template "%s" to "%s"', templateName, outputPath)
  let spin = spinner('Bootstrapping files from template').start()

  debug(`Copying template from : ${sourceDir}`)
  await copy(sourceDir, outputPath, {
    rename: useTypeScript ? toTypeScriptPath : undefined,
  })
  // The Media Library template ships its own eslint config (a
  // restricted-imports override for field modules), stored as .txt — same
  // trick as shared/gitignore.txt — so the repo's own ESLint doesn't pick it
  // up as the nearest config for the template files.
  if (isMediaLibraryTemplate) {
    await fs.rename(
      path.join(outputPath, 'eslint.config.txt'),
      path.join(outputPath, 'eslint.config.mjs'),
    )
  }
  debug(`Copying shared template code from : ${sharedDir}`)
  await copy(path.join(sharedDir, 'gitignore.txt'), outputPath, {rename: () => '.gitignore'})
  // Studio templates ship no AGENTS.md of their own, so copy the shared
  // agent guide into every non-app scaffold. The normal template copier
  // overwrites, so request exclusive copy to never clobber an AGENTS.md.
  if (!isAppTemplate && !isMediaLibraryTemplate) {
    await copyFileIfNotExists(path.join(sharedDir, 'AGENTS.md'), path.join(outputPath, 'AGENTS.md'))
  }
  // Dashboard apps dev and deploy differently, so their docs replace the
  // template's. Studio templates have no overlay.
  if (isAppTemplate && variables.workbench) {
    await copy(path.join(sharedDir, 'dashboard', templateName), outputPath)
  }

  if (useTypeScript) {
    await fs.copyFile(path.join(sharedDir, 'tsconfig.json'), path.join(outputPath, 'tsconfig.json'))
  }

  spin.succeed()

  if (isAppTemplate) {
    const appEntryPath = path.join(outputPath, 'src', 'App.tsx')
    const raw = await fs.readFile(appEntryPath, 'utf8')
    const rendered = processTemplate({
      template: raw,
      variables: {
        dataset: variables.dataset ?? '',
        projectId: variables.projectId ?? '',
      },
    })
    await fs.writeFile(appEntryPath, rendered)
  }

  // Merge global and template-specific plugins and dependencies

  // Resolve latest versions of Sanity-dependencies
  spin = spinner('Resolving latest module versions').start()
  const dependencyVersions = await resolveLatestVersions({
    ...baseDependencies.dependencies,
    ...baseDependencies.devDependencies,
    ...template.dependencies,
    ...template.devDependencies,
  })
  spin.succeed()

  // Use the resolved version for the given dependency
  const dependencies: Record<string, string> = {}
  for (const dependency of Object.keys({
    ...baseDependencies.dependencies,
    ...template.dependencies,
  })) {
    dependencies[dependency] = dependencyVersions[dependency]
  }

  const devDependencies: Record<string, string> = {}
  for (const dependency of Object.keys({
    ...baseDependencies.devDependencies,
    ...template.devDependencies,
  })) {
    devDependencies[dependency] = dependencyVersions[dependency]
  }

  let packageJsonName: string = packageName

  /**
   * Currently app init doesn't ask for a name, so we use the last part of the path
   */
  if (isAppTemplate || isMediaLibraryTemplate) {
    packageJsonName = slugify(path.basename(outputPath))
  }

  const title = variables.projectName || packageJsonName
  // Default the workbench app `slug` (the hostname the application is created
  // at on deploy). App init never asks for a name (`variables.projectName` is
  // just the cwd basename there), so apps follow their identity — the
  // output-path basename (`packageJsonName`) — while studios slug the entered
  // project name. Fall back to a constant when the source slugifies to
  // nothing (e.g. a fully non-latin name): an empty `slug` fails app config
  // validation, which is exactly what pre-filling it is meant to avoid.
  const slug = toAppSlug(isAppTemplate ? packageJsonName : title) ?? 'sanity-app'

  // Now create a package manifest (`package.json`) with the merged dependencies
  spin = spinner('Creating default project files').start()
  const packageManifest = createPackageManifest({
    dependencies,
    devDependencies,
    // Media Library config apps also skip the opinionated prettier config.
    isAppTemplate: isAppTemplate || isMediaLibraryTemplate,
    name: packageJsonName,
    scripts: template.scripts,
    type: template.type,
  })

  // ...and a studio config (`sanity.config.[ts|js]`) — only for studio
  // templates. App and media-library scaffolds don't write one, and building
  // it anyway would demand studio variables (projectId) they don't carry.
  const studioConfig =
    isAppTemplate || isMediaLibraryTemplate
      ? null
      : createStudioConfig({
          template: template.configTemplate,
          variables,
        })

  // ...and a CLI config (`sanity.cli.[ts|js]`)
  // oxlint-disable-next-line no-nested-ternary -- three scaffold shapes share one write path
  const cliConfig = isMediaLibraryTemplate
    ? createMediaLibraryCliConfig({organizationId: variables.organizationId})
    : isAppTemplate
      ? createAppCliConfig({
          entry: template.entry!,
          isWorkbenchApp: variables.workbench,
          organizationId: variables.organizationId,
          slug,
          title,
        })
      : createCliConfig({
          autoUpdates: variables.autoUpdates,
          dataset: variables.dataset,
          isWorkbenchApp: variables.workbench,
          organizationId: variables.organizationId,
          projectId: variables.projectId,
          slug,
          title,
        })

  // Write non-template files to disc
  const codeExt = useTypeScript ? 'ts' : 'js'
  await Promise.all(
    [
      studioConfig === null
        ? Promise.resolve(null)
        : writeFileIfNotExists(`sanity.config.${codeExt}`, studioConfig),
      writeFileIfNotExists(`sanity.cli.${codeExt}`, cliConfig),
      writeFileIfNotExists('package.json', packageManifest),

      // The Media Library template ships its own eslint.config.mjs (a
      // restricted-imports override for field modules) in the copied files.
      isMediaLibraryTemplate
        ? Promise.resolve(null)
        : writeFileIfNotExists(
            'eslint.config.mjs',
            `import studio from '@sanity/eslint-config-studio'\n\nexport default [...studio]\n`,
          ),
    ].filter(Boolean),
  )

  debug('Updating initial template metadata')
  if (variables.projectId) {
    await updateInitialTemplateMetadata(variables.projectId, `cli-${templateName}`)
  }

  // Finish up by providing init process with template-specific info
  spin.succeed()
  return template

  async function copyFileIfNotExists(sourcePath: string, targetPath: string): Promise<void> {
    try {
      await fs.copyFile(sourcePath, targetPath, fsConstants.COPYFILE_EXCL)
    } catch (err) {
      if (err.code === 'EEXIST') {
        output.warn(`\n${styleText('yellow', '⚠')} File "${targetPath}" already exists, skipping`)
      } else {
        throw err
      }
    }
  }

  async function writeFileIfNotExists(fileName: string, content: string): Promise<void> {
    const filePath = path.join(outputPath, fileName)

    if (opts.overwriteFiles) {
      // If overwrite is enabled, just write the file
      await fs.writeFile(filePath, content)
      return
    }

    try {
      await fs.writeFile(filePath, content, {flag: 'wx'})
    } catch (err) {
      if (err.code === 'EEXIST') {
        output.warn(`\n${styleText('yellow', '⚠')} File "${filePath}" already exists, skipping`)
      } else {
        throw err
      }
    }
  }
}

function toTypeScriptPath(originalPath: string): string {
  return originalPath.replace(/\.js$/, '.ts')
}

/** Lowercase, deburred, spaces to hyphens, everything else stripped. */
function slugify(value: string): string {
  return deburr(value.toLowerCase())
    .replaceAll(/\s+/g, '-')
    .replaceAll(/[^a-z0-9-]/g, '')
}
