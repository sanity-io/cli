import {existsSync} from 'node:fs'
import {writeFile} from 'node:fs/promises'
import path from 'node:path'
import {styleText} from 'node:util'

import {type Output} from '@sanity/cli-core'
import {getCliUserConfigPath} from '@sanity/cli-core/config'
import {getErrorMessage} from '@sanity/cli-core/errors'
import {input, logSymbols, select, spinner} from '@sanity/cli-core/ux'

import {type MintedProject, mintUnclaimedProject} from '../../../services/mintProject.js'
import {formatClaimDeadline} from '../../../util/formatClaimDeadline.js'
import {CLAIM_WINDOW_HOURS, DEFAULT_PROJECT_NAME} from '../../../util/mintProjectConstants.js'
import {recordUnclaimedProject} from '../../../util/unclaimedProjects.js'
import {InitError} from '../initError.js'

export type ProjectSetup = 'account' | 'skip' | 'temporary'

const TEMPORARY_PROJECT_ENV_FILE = '.env.local'

export async function promptForProjectSetup({
  allowSkip,
}: {
  allowSkip: boolean
}): Promise<ProjectSetup> {
  return select<ProjectSetup>({
    choices: [
      {name: 'Log in or create a free account', value: 'account'},
      {
        name: `Use a temporary project, no account needed (claim it within ${CLAIM_WINDOW_HOURS} hours to keep it)`,
        value: 'temporary',
      },
      ...(allowSkip
        ? [{name: "Skip the project, I'll connect one later", value: 'skip' as const}]
        : []),
    ],
    message: 'You are not logged in. How do you want to set up your project?',
  })
}

export async function promptForTemporaryProjectName(): Promise<string> {
  const name = await input({default: DEFAULT_PROJECT_NAME, message: 'Project name'})
  return name.trim() || DEFAULT_PROJECT_NAME
}

export async function createTemporaryProject(
  displayName: string,
  output: Output,
  outputPath: string | undefined,
): Promise<MintedProject> {
  // Prompted paths must be empty. Check explicit destinations before minting credentials.
  if (outputPath && existsSync(path.join(outputPath, TEMPORARY_PROJECT_ENV_FILE))) {
    throw new InitError(
      `The output directory already contains ${TEMPORARY_PROJECT_ENV_FILE}. Choose a different directory with --output-path.`,
      2,
    )
  }

  const spin = spinner('Creating a temporary project').start()
  let project: MintedProject
  try {
    project = await mintUnclaimedProject({displayName})
  } catch (err) {
    spin.fail()
    throw new InitError(`Failed to create a temporary project: ${getErrorMessage(err)}`, 1)
  }

  if (!recordUnclaimedProject(project)) {
    spin.fail()
    throw new InitError(
      `Temporary project ${project.resourceId} was created, but its credentials could not be saved. Make sure the CLI can write to ${getCliUserConfigPath()}.`,
      1,
    )
  }
  spin.succeed(`Created temporary project "${displayName}"`)

  output.log(`Project ID: ${styleText('cyan', project.resourceId)}`)
  output.log(`Dataset: ${styleText('cyan', project.datasetName)}`)
  output.log(`Claim link: ${styleText('cyan', project.claimUrl)}`)
  output.log(
    `Claim it by ${styleText('yellow', formatClaimDeadline(project.expiresAt))} to keep it. Claiming is free; unclaimed projects are deleted with their content.`,
  )
  output.log(`${project.termsNotice} ${project.termsUrl}`)
  output.log('')
  return project
}

/** Saves the project token next to the Studio so `sanity dev` and CLI commands can use it. */
export async function writeTemporaryProjectEnv(
  outputPath: string,
  project: MintedProject,
): Promise<void> {
  const lines = [
    '# Added by `sanity init`. Keep this file out of git: it holds a live project token.',
    `SANITY_AUTH_TOKEN="${project.token}"`,
    `SANITY_DATASET="${project.datasetName}"`,
    `SANITY_PROJECT_ID="${project.resourceId}"`,
  ]
  try {
    await writeFile(path.join(outputPath, TEMPORARY_PROJECT_ENV_FILE), `${lines.join('\n')}\n`, {
      flag: 'wx',
      mode: 0o600,
    })
  } catch (err) {
    throw new InitError(
      `The Studio was created, but saving its project token failed: ${getErrorMessage(err)}. Run \`sanity projects unclaimed --project ${project.resourceId}\` to find it.`,
      1,
    )
  }
}

export function printTemporaryProjectNextSteps(output: Output, project: MintedProject): void {
  output.log(
    `${logSymbols.warning} This is a temporary project. Claim it by ${styleText('yellow', formatClaimDeadline(project.expiresAt))} to keep it:`,
  )
  output.log(`  ${styleText('cyan', project.claimUrl)}`)
  output.log(
    'To sign in before claiming, replace $token with the URL-encoded SANITY_AUTH_TOKEN from the Studio’s .env.local file.',
  )
  output.log(`http://localhost:3333/#token=$token&claim=${encodeURIComponent(project.claimUrl)}`)
  output.log(
    `The project token is saved in ${TEMPORARY_PROJECT_ENV_FILE}. Keep that file out of git; anyone with the token can change the project.\n`,
  )
}

export function printSkippedProjectNextSteps(output: Output): void {
  output.log(
    `${logSymbols.warning} This Studio is not connected to a project yet, so it will not start until it is.`,
  )
  output.log(
    `Create a project with ${styleText('cyan', 'npx sanity projects create')}, then set ${styleText('cyan', 'projectId')} and ${styleText('cyan', 'dataset')} in sanity.config and sanity.cli.\n`,
  )
}
