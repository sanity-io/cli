import {existsSync} from 'node:fs'
import {mkdir, writeFile} from 'node:fs/promises'
import path from 'node:path'
import {styleText} from 'node:util'

import {
  type Output,
  readPackageJson,
  subdebug,
  type TelemetryUserProperties,
} from '@sanity/cli-core'
import {confirm} from '@sanity/cli-core/ux'
import {type TelemetryTrace} from '@sanity/telemetry'
import {lt, minVersion, validRange} from 'semver'

import {
  promptForAppendEnv,
  promptForEmbeddedStudio,
  promptForNextTemplate,
  promptForStudioPath,
} from '../../prompts/init/nextjs.js'
import {promptForTypeScript} from '../../prompts/init/promptForTypescript.js'
import {createCorsOrigin, listCorsOrigins} from '../../services/cors.js'
import {type InitStepResult} from '../../telemetry/init.telemetry.js'
import {getPeerDependencies} from '../../util/packageManager/getPeerDependencies.js'
import {getAddCommand, installNewPackages} from '../../util/packageManager/installPackages.js'
import {type PackageManager} from '../../util/packageManager/packageManagerChoice.js'
import {type EditorName} from '../mcp/editorConfigs.js'
import {countNestedFolders} from './countNestedFolders.js'
import {createOrAppendEnvVars} from './env/createOrAppendEnvVars.js'
import {InitError} from './initError.js'
import {
  flagOrDefault,
  getPostInitMCPPrompt,
  shouldPrompt,
  writeStagingEnvIfNeeded,
} from './initHelpers.js'
import {resolvePackageManager} from './resolvePackageManager.js'
import {
  sanityCliTemplate,
  sanityConfigTemplate,
  sanityFolder,
  sanityStudioTemplate,
} from './templates/nextjs/index.js'
import {type InitOptions, type VersionedFramework} from './types.js'

const debug = subdebug('init')

// The first next-sanity that accepts sanity 7 as a peer. A bare major would let
// npm keep an older installed 13.x, since that already satisfies it.
const NEXT_SANITY_PACKAGE = 'next-sanity@^13.5.2'

// The react floor `sanity@7` peer-requires.
const REACT_FLOOR = '19.3.1'

async function readDeclaredDependencies(workDir: string): Promise<Record<string, string>> {
  const manifest = await readPackageJson(path.join(workDir, 'package.json'), {
    skipSchemaValidation: true,
  }).catch(() => null)
  return {...manifest?.devDependencies, ...manifest?.dependencies}
}

/**
 * Raises `react` and `react-dom` to the floor `sanity` peer-requires when the
 * app declares React 19 below it: npm fails peer resolution on an exact pin
 * below the floor. Other React majors are left as they are.
 */
async function getReactUpgrades(workDir: string): Promise<string[]> {
  const declared = await readDeclaredDependencies(workDir)
  const belowFloor = ['react', 'react-dom'].some((name) => {
    const range = declared[name]
    const lowest = range && validRange(range) ? minVersion(range) : null
    return lowest?.major === 19 && lt(lowest, REACT_FLOOR)
  })

  return belowFloor ? [`react@^${REACT_FLOOR}`, `react-dom@^${REACT_FLOOR}`] : []
}

async function writeOrOverwrite(
  filePath: string,
  content: string,
  workDir: string,
  options: InitOptions,
) {
  if (existsSync(filePath)) {
    let overwrite = flagOrDefault(options.overwriteFiles, false)
    if (shouldPrompt(options.unattended, options.overwriteFiles)) {
      overwrite = await confirm({
        default: false,
        message: `File ${styleText(
          'yellow',
          filePath.replace(workDir, ''),
        )} already exists. Do you want to overwrite it?`,
      })
    }

    if (!overwrite) {
      return
    }
  }

  // make folder if not exists
  const folderPath = path.dirname(filePath)

  try {
    await mkdir(folderPath, {recursive: true})
  } catch {
    debug('Error creating folder %s', folderPath)
  }

  await writeFile(filePath, content, {
    encoding: 'utf8',
  })
}

// write sanity folder files
async function writeSourceFiles({
  fileExtension,
  files,
  folderPath,
  options,
  srcFolderPrefix,
  workDir,
}: {
  fileExtension: string
  files: Record<string, Record<string, string> | string>
  folderPath?: string
  options: InitOptions
  srcFolderPrefix?: boolean
  workDir: string
}) {
  for (const [filePath, content] of Object.entries(files)) {
    // check if file ends with full stop to indicate it's file and not directory (this only works with our template tree structure)
    if (filePath.includes('.') && typeof content === 'string') {
      await writeOrOverwrite(
        path.join(
          workDir,
          srcFolderPrefix ? 'src' : '',
          'sanity',
          folderPath || '',
          `${filePath}${fileExtension}`,
        ),
        content,
        workDir,
        options,
      )
    } else {
      await mkdir(path.join(workDir, srcFolderPrefix ? 'src' : '', 'sanity', filePath), {
        recursive: true,
      })
      if (typeof content === 'object') {
        await writeSourceFiles({
          fileExtension,
          files: content,
          folderPath: filePath,
          options,
          srcFolderPrefix,
          workDir,
        })
      }
    }
  }
}

export async function initNextJs({
  datasetName,
  detectedFramework,
  envFilename,
  mcpConfigured,
  options,
  output,
  projectId,
  trace,
  workDir,
}: {
  datasetName: string
  detectedFramework: VersionedFramework | null
  envFilename: string
  mcpConfigured: EditorName[]
  options: InitOptions
  output: Output
  projectId: string
  trace: TelemetryTrace<TelemetryUserProperties, InitStepResult>
  workDir: string
}): Promise<void> {
  const {
    install,
    nextjsAppendEnv,
    nextjsEmbedStudio,
    packageManager,
    template,
    typescript,
    unattended,
  } = options
  let useTypeScript = flagOrDefault(typescript, true)
  if (shouldPrompt(unattended, typescript)) {
    useTypeScript = await promptForTypeScript()
  }
  trace.log({
    selectedOption: useTypeScript ? 'yes' : 'no',
    step: 'useTypeScript',
  })

  const fileExtension = useTypeScript ? 'ts' : 'js'
  let embeddedStudio = flagOrDefault(nextjsEmbedStudio, true)
  if (shouldPrompt(unattended, nextjsEmbedStudio)) {
    embeddedStudio = await promptForEmbeddedStudio()
  }
  let hasSrcFolder = false

  if (embeddedStudio) {
    // find source path (app or src/app)
    const appDir = 'app'
    let srcPath = path.join(workDir, appDir)

    if (!existsSync(srcPath)) {
      srcPath = path.join(workDir, 'src', appDir)
      hasSrcFolder = true
      if (!existsSync(srcPath)) {
        try {
          await mkdir(srcPath, {recursive: true})
        } catch {
          debug('Error creating folder %s', srcPath)
        }
      }
    }

    const studioPath = unattended ? '/studio' : await promptForStudioPath()

    const embeddedStudioRouteFilePath = path.join(
      srcPath,
      `${studioPath}/`,
      `[[...tool]]/page.${fileExtension}x`,
    )

    // this selects the correct template string based on whether the user is using the app or pages directory and
    // replaces the ":configPath:" placeholder in the template with the correct path to the sanity.config.ts file.
    // we account for the user-defined embeddedStudioPath (default /studio) is accounted for by creating enough "../"
    // relative paths to reach the root level of the project
    await writeOrOverwrite(
      embeddedStudioRouteFilePath,
      sanityStudioTemplate.replace(
        ':configPath:',
        `${'../'.repeat(countNestedFolders(path.dirname(embeddedStudioRouteFilePath.slice(workDir.length))))}sanity.config`,
      ),
      workDir,
      options,
    )

    const sanityConfigPath = path.join(workDir, `sanity.config.${fileExtension}`)
    await writeOrOverwrite(
      sanityConfigPath,
      sanityConfigTemplate(hasSrcFolder)
        .replace(':route:', embeddedStudioRouteFilePath.slice(workDir.length).replace('src/', ''))
        .replace(':basePath:', studioPath),
      workDir,
      options,
    )
  }

  const sanityCliPath = path.join(workDir, `sanity.cli.${fileExtension}`)
  await writeOrOverwrite(sanityCliPath, sanityCliTemplate, workDir, options)

  let templateToUse = template ?? 'clean'
  if (shouldPrompt(unattended, template)) {
    templateToUse = await promptForNextTemplate()
  }

  await writeSourceFiles({
    fileExtension,
    files: sanityFolder(useTypeScript, templateToUse as 'blog' | 'clean'),
    folderPath: undefined,
    options,
    srcFolderPrefix: hasSrcFolder,
    workDir,
  })

  let appendEnv = flagOrDefault(nextjsAppendEnv, true)
  if (shouldPrompt(unattended, nextjsAppendEnv)) {
    appendEnv = await promptForAppendEnv(envFilename)
  }

  if (appendEnv) {
    await createOrAppendEnvVars({
      envVars: {
        DATASET: datasetName,
        PROJECT_ID: projectId,
      },
      filename: envFilename,
      framework: detectedFramework,
      log: true,
      output,
      outputPath: workDir,
    })
  }

  if (embeddedStudio) {
    const nextjsLocalDevOrigin = 'http://localhost:3000'
    const existingCorsOrigins = await listCorsOrigins(projectId)
    const hasExistingCorsOrigin = existingCorsOrigins.some(
      (item: {origin: string}) => item.origin === nextjsLocalDevOrigin,
    )
    if (!hasExistingCorsOrigin) {
      try {
        const createCorsRes = await createCorsOrigin({
          allowCredentials: true,
          origin: nextjsLocalDevOrigin,
          projectId,
        })

        output.log(
          createCorsRes.id
            ? `Added ${nextjsLocalDevOrigin} to CORS origins`
            : `Failed to add ${nextjsLocalDevOrigin} to CORS origins`,
        )
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        debug(`Error creating new CORS Origin ${nextjsLocalDevOrigin}: ${message}`)
        throw new InitError(`Failed to add ${nextjsLocalDevOrigin} to CORS origins: ${message}`, 1)
      }
    }
  }

  const chosen = await resolvePackageManager({
    interactive: !unattended,
    output,
    packageManager: packageManager as PackageManager,
    targetDir: workDir,
  })
  trace.log({selectedOption: chosen, step: 'selectPackageManager'})
  // These move as a set with the `sanity` major: NEXT_SANITY_PACKAGE has to
  // accept it as a peer, and the rest are the ranges it depends on or
  // peer-requires, so an older install already within the major is raised too.
  const packages = [
    '@sanity/vision@7',
    'sanity@7',
    '@sanity/image-url@^2.2.0',
    'styled-components@^6.7.0',
  ]
  if (templateToUse === 'blog') {
    packages.push('@sanity/icons@^5.4.1')
  }
  packages.push(...(await getReactUpgrades(workDir)))

  if (install) {
    // One install, so npm upgrades an older next-sanity in the same resolution
    // instead of first rejecting `sanity` against that version's peer range.
    // Yarn doesn't install peers, so it adds next-sanity afterwards with the
    // ones the app doesn't declare yet. Re-adding a declared one would rewrite
    // its range to next-sanity's looser peer range.
    await installNewPackages(
      {
        packageManager: chosen,
        packages: chosen === 'yarn' ? packages : [...packages, NEXT_SANITY_PACKAGE],
      },
      {output, workDir},
    )

    if (chosen === 'yarn') {
      const declared = await readDeclaredDependencies(workDir)
      const peerDeps = (await getPeerDependencies(NEXT_SANITY_PACKAGE, workDir)).filter(
        (spec) => !Object.hasOwn(declared, spec.slice(0, spec.indexOf('@', 1))),
      )
      await installNewPackages(
        {packageManager: 'yarn', packages: [NEXT_SANITY_PACKAGE, ...peerDeps]},
        {output, workDir},
      )
    }
  } else {
    // Unlike the studio templates, none of this is declared in a scaffolded
    // package.json - the packages only land by way of the package manager - so
    // name them rather than pointing at a bare install.
    output.log(
      `Skipped dependency install. Run ${getAddCommand(chosen, [...packages, NEXT_SANITY_PACKAGE])} to add them.`,
    )
  }

  output.log(
    `\n${styleText('green', 'Success!')} Your Sanity configuration files has been added to this project`,
  )
  if (mcpConfigured && mcpConfigured.length > 0) {
    const message = await getPostInitMCPPrompt(mcpConfigured)
    output.log(`\n${message}`)
    output.log(`\nLearn more: ${styleText('cyan', 'https://mcp.sanity.io')}`)
    output.log(
      `\nHave feedback? Tell us in the community: ${styleText('cyan', 'https://www.sanity.io/community/join')}`,
    )
  }

  await writeStagingEnvIfNeeded(output, workDir)
}
