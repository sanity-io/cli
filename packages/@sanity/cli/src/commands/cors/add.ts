import fs from 'node:fs'
import path from 'node:path'
import {styleText} from 'node:util'

import {Args, Flags} from '@oclif/core'
import {exitCodes, SanityCommand, subdebug} from '@sanity/cli-core'
import {getCliExecutionContext} from '@sanity/cli-core/executionContext'
import {confirm, logSymbols} from '@sanity/cli-core/ux'
import {oneline} from 'oneline'

import {filterAndValidateOrigin} from '../../actions/cors/filterAndValidateOrigin.js'
import {
  assertDirectResourceWriteAllowed,
  resolveBlueprintMode,
} from '../../actions/targets/blueprintMode.js'
import {readProjectTarget} from '../../actions/targets/targetEnvironment.js'
import {promptForProject} from '../../prompts/promptForProject.js'
import {createCorsOrigin} from '../../services/cors.js'
import {getBlueprintsFlag, getProjectIdFlag} from '../../util/sharedFlags.js'

const addCorsDebug = subdebug('cors:add')

export class Add extends SanityCommand<typeof Add> {
  static override args = {
    origin: Args.string({
      description: 'Origin to allow (e.g., https://example.com)',
      required: true,
    }),
  }

  static override description = 'Add a CORS origin to the project'

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %>',
      description: 'Interactively add a CORS origin',
    },
    {
      command: '<%= config.bin %> <%= command.id %> http://localhost:3000 --no-credentials',
      description: 'Add a localhost origin without credentials',
    },
    {
      command: '<%= config.bin %> <%= command.id %> https://myapp.com --credentials',
      description: 'Add a production origin with credentials allowed',
    },
    {
      command: '<%= config.bin %> <%= command.id %> https://myapp.com --project abc123',
      description: 'Add a CORS origin for a specific project',
    },
  ]

  static override flags = {
    ...getBlueprintsFlag(),
    ...getProjectIdFlag({
      description: 'Project ID to add CORS origin to',
      semantics: 'override',
    }),
    credentials: Flags.boolean({
      allowNo: true,
      default: undefined,
      description: 'Allow credentials (token/cookie) to be sent from this origin',
      required: false,
    }),
    yes: Flags.boolean({
      char: 'y',
      description: 'Confirm risky wildcard origins without prompting',
    }),
  }

  public async run(): Promise<void> {
    const {args, flags} = await this.parse(Add)
    assertDirectResourceWriteAllowed(resolveBlueprintMode(flags.blueprints), {
      blueprintResource: 'CORS origins',
      operation: 'add a CORS origin',
    })
    const {origin} = args

    // Ensure we have project context
    const projectId =
      readProjectTarget(flags.project) ??
      (await this.getProjectId({
        fallback: () =>
          promptForProject({
            requiredPermissions: [{grant: 'create', permission: 'sanity.project.cors'}],
          }),
      }))

    // Check if the origin argument looks like a file path and warn. This only
    // makes sense for shell usage (unquoted globs expanding to filenames), so
    // programmatic invocations skip it — they must never probe the host's
    // filesystem.
    if (!getCliExecutionContext()) {
      try {
        const isFile = fs.existsSync(path.join(process.cwd(), args.origin))
        if (isFile) {
          this.warn(`Origin "${args.origin}?" Remember to quote values (sanity cors add "*")`)
        }
      } catch {
        // Ignore errors checking if it's a file
      }
    }

    const filteredOrigin = await filterAndValidateOrigin(origin, this.output)
    const hasWildcard = origin.includes('*')

    if (hasWildcard) {
      if (this.isUnattended() && !flags.yes) {
        this.error('Wildcard origins require confirmation. Pass `--yes` to continue.', {
          exit: exitCodes.USAGE_ERROR,
        })
      }
      const confirmed = flags.yes || (await this.promptForWildcardConfirmation(origin))
      if (!confirmed) {
        this.log('CORS origin not added')
        this.exit(exitCodes.USER_ABORT)
      }
    }

    const allowCredentials =
      flags.credentials === undefined
        ? this.isUnattended()
          ? false
          : await this.promptForCredentials(filteredOrigin, hasWildcard)
        : Boolean(flags.credentials)

    if (filteredOrigin !== origin) {
      this.log(`Normalized origin to: ${filteredOrigin}`)
    }

    try {
      const response = await createCorsOrigin({
        allowCredentials,
        origin: filteredOrigin,
        projectId,
      })

      addCorsDebug(`CORS origin added successfully`, response)

      this.log('CORS origin added')
    } catch (error) {
      const err = error as Error

      addCorsDebug(`Error adding CORS origin`, err)
      this.error(`CORS origin addition failed:\n${err.message}`, {exit: exitCodes.RUNTIME_ERROR})
    }
  }

  /**
   * Prompt the user for credentials
   *
   * @param origin - The normalized origin to allow
   * @param hasWildcard - Whether the origin contains a wildcard
   * @returns - Whether to allow credentials
   */
  private async promptForCredentials(origin: string, hasWildcard: boolean) {
    this.log('')
    const warning = styleText('yellow', `${logSymbols.warning} Warning:`)
    const source = hasWildcard ? 'any matching origin' : 'this origin'
    this.log(
      `${warning} Scripts from ${source} can use a signed-in user's credentials to read or change data on their behalf.`,
    )
    if (hasWildcard) this.log('Only enable credentials for specific origins you trust.')
    this.log('')

    return confirm({
      default: false,
      message: `Allow credentials from "${origin}"?`,
    })
  }

  /**
   * Prompt the user for wildcard confirmation
   *
   * @param origin - The origin to check for wildcards
   * @returns - Whether to allow the origin
   */
  private async promptForWildcardConfirmation(origin: string) {
    this.log('')
    this.log(styleText('yellow', `${logSymbols.warning} Warning: Examples of allowed origins:`))

    if (origin === '*') {
      this.log('- http://www.some-malicious.site')
      this.log('- https://not.what-you-were-expecting.com')
      this.log('- https://high-traffic-site.com')
      this.log('- http://192.168.1.1:8080')
    } else {
      this.log(`- ${origin.replace(/:\*/, ':1234').replaceAll('*', 'foo')}`)
      this.log(`- ${origin.replace(/:\*/, ':3030').replaceAll('*', 'foo.bar')}`)
    }

    this.log('')

    return confirm({
      default: false,
      message: oneline`
      Using wildcards can be ${styleText('red', 'risky')}.
      Are you ${styleText('underline', 'absolutely sure')} you want to allow this origin?`,
    })
  }
}
