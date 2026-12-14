import {Args, Command, Flags} from '@oclif/core'
import {CLIError} from '@oclif/core/errors'
import {exitCodes, getCliToken, SanityCommand} from '@sanity/cli-core'
import {getTelemetryTokenDigest} from '@sanity/cli-setup/telemetry'

import {initAction} from '../actions/init/initAction.js'
import {InitError} from '../actions/init/initError.js'
import {printNewInstructions} from '../actions/init/printNewInstructions.js'
import {flagsToInitOptions, PROJECT_SETUP_EXCLUSIVE} from '../actions/init/types.js'
import {CLAIM_WINDOW_HOURS} from '../util/mintProjectConstants.js'
import {getBlueprintsFlag, getProjectIdFlag} from '../util/sharedFlags.js'
import {defineCommandTelemetry} from '../util/telemetry/commandTelemetry.js'

export class InitCommand extends SanityCommand<typeof InitCommand> {
  static override args = {type: Args.string({hidden: true})}
  static override description = 'Initialize a new Sanity Studio, project and/or app'
  static override enableJsonFlag = true

  static override examples = [
    '<%= config.bin %> <%= command.id %>',
    {
      command: '<%= config.bin %> <%= command.id %> --temporary-project --with-nextjs --yes',
      description: 'Set up a Studio and website without an account',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --temporary-project --bare --json',
      description: 'Create a temporary project and print its claim details as JSON',
    },
    {
      command: '<%= config.bin %> <%= command.id %> --dataset-default',
      description: 'Initialize a new project with a public dataset named "production"',
    },
    {
      command:
        '<%= config.bin %> <%= command.id %> -y --project abc123 --dataset production --output-path ~/myproj',
      description: 'Initialize a project with the given project ID and dataset to the given path',
    },
    {
      command:
        '<%= config.bin %> <%= command.id %> -y --project abc123 --dataset staging --template moviedb --output-path .',
      description:
        'Initialize a project with the given project ID and dataset using the moviedb template to the given path',
    },
    {
      command:
        '<%= config.bin %> <%= command.id %> -y --project-name "Movies Unlimited" --dataset moviedb --visibility private --template moviedb --output-path /Users/espenh/movies-unlimited',
      description: 'Create a brand new project with name "Movies Unlimited"',
    },
  ] satisfies Array<Command.Example>

  static override flags = {
    'auto-updates': Flags.boolean({
      allowNo: true,
      default: true,
      description: 'Enable auto updates of studio versions',
      exclusive: ['bare'],
    }),
    bare: Flags.boolean({
      description:
        'Print project details without scaffolding a Studio. Use --temporary-project --bare --json for claim details.',
    }),
    ...getBlueprintsFlag({
      description: 'Set up a Blueprint workspace',
      relationships: [
        {
          flags: ['bare', 'dashboard', 'env', 'template'].map((name) => ({
            name,
            when: async (flags) => flags.blueprints === true,
          })),
          type: 'none',
        },
      ],
    }),
    coupon: Flags.string({
      description:
        'Optionally select a coupon for a new project (cannot be used with --project-plan)',
      exclusive: ['project-plan'],
      helpValue: '<code>',
    }),
    'create-project': Flags.string({
      deprecated: {message: 'Use --project-name instead'},
      description: 'Create a new project with the given name',
      helpValue: '<name>',
      hidden: true,
    }),
    dashboard: Flags.boolean({
      description: 'Set up the project to run in the Sanity Dashboard (beta)',
      exclusive: ['bare', 'env'],
    }),
    dataset: Flags.string({
      description: 'Dataset name for the studio',
      exclusive: ['dataset-default'],
      helpValue: '<name>',
    }),
    'dataset-default': Flags.boolean({
      description: 'Set up a project with a public dataset named "production"',
    }),
    env: Flags.string({
      description: 'Write environment variables to file',
      exclusive: ['bare'],
      helpValue: '<filename>',
      parse: async (input) => {
        if (!input.startsWith('.env')) {
          throw new CLIError('Env filename (`--env`) must start with `.env`')
        }
        return input
      },
    }),
    'from-create': Flags.boolean({
      description: 'Internal flag to indicate that the command is run from create-sanity',
      hidden: true,
    }),
    git: Flags.string({
      default: undefined,
      description: 'Specify a commit message for initial commit, or disable git init',
      exclusive: ['bare'],
      // oclif doesn't indent correctly with custom help labels, thus leading space :/
      helpLabel: '    --[no-]git',
      helpValue: '<message>',
    }),
    'import-dataset': Flags.boolean({
      allowNo: true,
      default: undefined,
      description: 'Import template sample dataset',
    }),
    install: Flags.boolean({
      allowNo: true,
      default: true,
      description: 'Install dependencies after scaffolding',
      exclusive: ['bare'],
    }),
    instructions: Flags.boolean({
      description: 'Print the setup guide for AI agents without creating a project or files',
    }),
    mcp: Flags.boolean({
      allowNo: true,
      default: true,
      description: 'Enable AI editor integration (MCP) setup',
    }),
    'nextjs-add-config-files': Flags.boolean({
      allowNo: true,
      default: undefined,
      description: 'Add config files to Next.js project',
      helpGroup: 'Next.js',
    }),
    'nextjs-append-env': Flags.boolean({
      allowNo: true,
      default: undefined,
      description: 'Append project ID and dataset to .env file',
      helpGroup: 'Next.js',
    }),
    'nextjs-embed-studio': Flags.boolean({
      allowNo: true,
      default: undefined,
      description: 'Embed the Studio in Next.js application',
      helpGroup: 'Next.js',
    }),
    // oclif doesn't support a boolean/string flag combination, but listing both a
    // `--git` and a `--no-git` flag in help breaks conventions, so we hide this one,
    // but use it to "combine" the two in the actual logic.
    'no-git': Flags.boolean({
      description: 'Disable git initialization',
      exclusive: ['git'],
      hidden: true,
    }),
    organization: Flags.string({
      description:
        'Organization ID to use for the project (required for unattended project creation)',
      helpValue: '<id>',
    }),
    'output-path': Flags.string({
      description: 'Path to write studio project to',
      exclusive: ['bare'],
      helpValue: '<path>',
    }),
    'overwrite-files': Flags.boolean({
      allowNo: true,
      default: undefined,
      description: 'Overwrite existing files',
    }),
    'package-manager': Flags.string({
      description: 'Specify which package manager to use [allowed: npm, yarn, pnpm]',
      exclusive: ['bare'],
      helpValue: '<manager>',
      options: ['npm', 'yarn', 'pnpm'],
    }),
    'with-nextjs': Flags.boolean({
      dependsOn: ['temporary-project'],
      description:
        'Create a Studio in ./sanity with --temporary-project. Add a Next.js website in ./web unless an app already exists.',
      exclusive: [
        'bare',
        'output-path',
        'nextjs-add-config-files',
        'nextjs-append-env',
        'nextjs-embed-studio',
      ],
      helpGroup: 'Next.js',
    }),
    ...getProjectIdFlag({
      description: 'Project ID to use for the studio',
      exclusive: ['create-project', 'project-name'],
      semantics: 'specify',
    }),
    'project-name': Flags.string({
      description: 'Create a new project with the given name',
      exclusive: ['project', 'create-project'],
      helpValue: '<name>',
    }),
    'project-plan': Flags.string({
      description: 'Optionally select a plan for a new project',
      helpValue: '<name>',
    }),
    provider: Flags.string({
      description: 'Login provider to use',
      helpValue: '<provider>',
    }),
    quickstart: Flags.boolean({
      deprecated: true,
      description:
        'Used for initializing a project from a server schema that is saved in the Journey API',
      hidden: true,
    }),
    reconfigure: Flags.boolean({
      deprecated: {
        message: 'This flag is no longer supported',
        version: '3.0.0',
      },
      description: 'Reconfigure an existing project',
      hidden: true,
    }),
    skills: Flags.boolean({
      allowNo: true,
      default: true,
      description: 'Install Sanity agent skills globally for detected AI editors',
    }),
    'skip-project': Flags.boolean({
      description:
        'Set up the Studio without a project or account, and connect a project later (built-in Studio templates only)',
      exclusive: [
        ...PROJECT_SETUP_EXCLUSIVE,
        'bare',
        'temporary-project',
        'project-name',
        'import-dataset',
      ],
    }),
    template: Flags.string({
      description: 'Project template to use [default: "clean"]',
      exclusive: ['bare'],
      helpValue: '<template>',
    }),
    // Porting over a beta flag
    // Oclif doesn't seem to support something in beta so hiding for now
    'template-token': Flags.string({
      description: 'Used for accessing private GitHub repo templates',
      hidden: true,
    }),
    'temporary-project': Flags.boolean({
      description: `Create a temporary project without an account, which you claim within ${CLAIM_WINDOW_HOURS} hours to keep (built-in Studio templates only)`,
      exclusive: [...PROJECT_SETUP_EXCLUSIVE, 'skip-project'],
    }),
    typescript: Flags.boolean({
      allowNo: true,
      default: undefined,
      description: 'Enable TypeScript support',
      exclusive: ['bare'],
    }),
    visibility: Flags.string({
      description: 'Visibility mode for dataset',
      helpValue: '<mode>',
      options: ['public', 'private'],
    }),
    yes: Flags.boolean({
      char: 'y',
      default: false,
      description:
        'Unattended mode, answers "yes" to any "yes/no" prompt and otherwise uses defaults',
    }),
  }

  static telemetry = defineCommandTelemetry(this.flags, {
    redact: [
      'template-token',
      'template',
      'git',
      'env',
      'output-path',
      'project-name',
      'create-project',
      'coupon',
    ],
  })

  public async run(): Promise<void> {
    if (this.flags.instructions) {
      if (this.jsonEnabled()) {
        throw new CLIError('Remove --json to print the setup guide with --instructions.', {
          exit: exitCodes.USAGE_ERROR,
        })
      }
      return printNewInstructions(this.output, {fromInit: true})
    }

    let mcpMode: 'auto' | 'prompt' | 'skip' = 'prompt'
    if (!this.flags.mcp || !this.resolveIsInteractive()) {
      mcpMode = 'skip'
    } else if (this.isUnattended()) {
      // Any unattended run (e.g. --yes, --json) configures MCP with defaults rather than prompting
      mcpMode = 'auto'
    }

    // Mirror MCP's environment gating: skip install in test environments
    // ensure e2e / CI tests don't run the bundled skills CLI.
    let skillsMode: 'auto' | 'prompt' | 'skip' = 'auto'
    if (!this.flags.skills || !this.resolveIsInteractive()) {
      skillsMode = 'skip'
    }

    const reportTokenDigest =
      this.flags['from-create'] && this.flags.blueprints && blueprintTokenDigestListener
        ? reportBlueprintTokenDigest
        : undefined
    await reportTokenDigest?.()

    try {
      await initAction(
        flagsToInitOptions(this.flags, this.isUnattended(), this.args, mcpMode, skillsMode),
        {
          onAuthenticated: reportTokenDigest,
          output: this.output,
          telemetry: this.telemetry,
          workDir: process.cwd(),
        },
      )
    } catch (error) {
      if (error instanceof InitError) {
        this.error(error.message, {exit: error.exitCode})
      }
      throw error
    }
  }
}

let blueprintTokenDigestListener: ((digest: string | null) => void) | undefined

/**
 * create-sanity runs init in-process and sets this to learn which account ran
 * Blueprint setup.
 *
 * @internal
 */
export function setBlueprintTokenDigestListener(
  listener: ((digest: string | null) => void) | undefined,
): void {
  blueprintTokenDigestListener = listener
}

async function reportBlueprintTokenDigest(): Promise<void> {
  try {
    const token = await getCliToken()
    blueprintTokenDigestListener?.(token ? getTelemetryTokenDigest(token) : null)
  } catch {
    // A failing telemetry listener must not interrupt setup.
  }
}
