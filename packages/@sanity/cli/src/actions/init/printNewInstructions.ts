import {CLIError} from '@oclif/core/errors'
import {exitCodes, type Output} from '@sanity/cli-core'

import {
  fetchNewInstructions,
  INSTRUCTIONS_URL,
  InstructionsUnavailableError,
} from '../../services/newInstructions.js'
import {SANITY_NEW_URL} from '../../util/mintProjectConstants.js'

/**
 * Prepended to the fetched instructions so an agent cannot read this command's success as the
 * project already existing. The fetched guide stays verbatim.
 */
const INSTRUCTIONS_HEADER = '# Nothing has been created yet — follow these steps.'

/**
 * Dumps the guide from sanity.new verbatim, so an agent gets the whole document rather than a
 * summary produced by whatever fetched it.
 */
export async function printNewInstructions(output: Output, {fromInit = false} = {}): Promise<void> {
  let instructions: string
  try {
    instructions = await fetchNewInstructions()
  } catch (err) {
    if (err instanceof InstructionsUnavailableError) {
      throw new CLIError(err.message, {
        code: 'INSTRUCTIONS_UNAVAILABLE',
        exit: exitCodes.RUNTIME_ERROR,
        suggestions: [
          `Fetch them directly: curl -sSL ${INSTRUCTIONS_URL}`,
          `Or open ${SANITY_NEW_URL} in a browser`,
        ],
      })
    }
    throw err
  }

  const header = fromInit
    ? `${INSTRUCTIONS_HEADER}

Use the following command for the \`sanity new\` step in this guide. Run it only once.

    npm create sanity@latest -- --temporary-project --with-nextjs --project-name "<project name>" --yes

For a project without local scaffolding, replace \`--with-nextjs\` with \`--bare\`. Add \`--json\` for machine-readable claim details.`
    : INSTRUCTIONS_HEADER
  output.log(`${header}\n\n${instructions}`)
}
