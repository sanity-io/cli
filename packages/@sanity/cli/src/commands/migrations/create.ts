import {
  access,
  constants,
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  rm,
  rmdir,
  writeFile,
} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {styleText} from 'node:util'

import {Args, Flags} from '@oclif/core'
import {exitCodes, SanityCommand} from '@sanity/cli-core'
import {confirm, input, select} from '@sanity/cli-core/ux'

import {
  MIGRATION_SCRIPT_EXTENSIONS,
  MIGRATIONS_DIRECTORY,
} from '../../actions/migration/constants.js'
import {
  minimalAdvanced,
  minimalSimple,
  renameField,
  renameType,
  stringToPTE,
} from '../../actions/migration/templates/index.js'

const TEMPLATES = [
  {name: 'Minimalistic migration to get you started', template: minimalSimple},
  {name: 'Rename an object type', template: renameType},
  {name: 'Rename a field', template: renameField},
  {name: 'Convert string field to Portable Text', template: stringToPTE},
  {
    name: 'Advanced template using async iterators providing more fine grained control',
    template: minimalAdvanced,
  },
]

export class CreateMigrationCommand extends SanityCommand<typeof CreateMigrationCommand> {
  static override args = {
    title: Args.string({
      description: 'Title of migration',
      required: false,
    }),
  }

  static override description = 'Create a new migration within your project'

  static override examples = [
    {
      command: '<%= config.bin %> <%= command.id %>',
      description: 'Create a new migration, prompting for title and options',
    },
    {
      command: '<%= config.bin %> <%= command.id %> "Rename field from location to address"',
      description: 'Create a new migration with the provided title, prompting for options',
    },
    {
      command: '<%= config.bin %> <%= command.id %> "Add event descriptions" --yes',
      description: 'Create a migration from the minimal template without prompts',
    },
  ]

  static override flags = {
    yes: Flags.boolean({
      char: 'y',
      description:
        'Use the minimal template without prompts or a document-type filter. Requires a title with an unused migration ID.',
    }),
  }

  static override hiddenAliases = ['migration:create']

  public async run(): Promise<void> {
    const {args, flags} = await this.parse(CreateMigrationCommand)
    if (flags.yes && !args.title?.trim()) {
      this.error('Pass a migration title with --yes.', {exit: exitCodes.USAGE_ERROR})
    }
    const {directory: workDir} = await this.getProjectRoot()

    const title = args.title?.trim() ? args.title : await this.promptForTitle()
    const types = flags.yes ? '' : await this.promptForDocumentTypes()
    const template = flags.yes ? minimalSimple : (await this.promptForTemplate()).template

    const renderedTemplate = (template || minimalSimple)({
      documentTypes: types
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      migrationName: title,
    })

    const sluggedName = title
      .toLowerCase()
      .normalize('NFD')
      .replaceAll(/\p{Mn}/gu, '')
      .replaceAll(/\s+/g, '-')
      .replaceAll(/[^a-z0-9-]/g, '')

    if (!sluggedName) {
      this.error(
        `Could not derive a valid migration name from title ${JSON.stringify(
          title,
        )}. Use a title that contains at least one letter or number.`,
        {exit: exitCodes.RUNTIME_ERROR},
      )
    }

    const destDir = path.join(workDir, MIGRATIONS_DIRECTORY, sluggedName)
    const definitionFile = path.join(destDir, 'index.ts')

    const dirCreated = flags.yes
      ? await this.createUnattendedMigration(destDir, definitionFile, renderedTemplate)
      : await this.createMigrationFile(destDir, definitionFile, renderedTemplate)

    if (dirCreated) {
      this.log()
      this.log(`${styleText('green', '✓')} Migration created!`)
      this.log()
      this.log('Next steps:')
      this.log(
        `Open ${styleText(
          'bold',
          definitionFile,
        )} in your code editor and write the code for your migration.`,
      )
      this.log(
        `Dry run the migration with:\n\`${styleText(
          'bold',
          `sanity migration run ${sluggedName} --project=<projectId> --dataset <dataset> `,
        )}\``,
      )
      this.log(
        `Run the migration against a dataset with:\n \`${styleText(
          'bold',
          `sanity migration run ${sluggedName} --project=<projectId> --dataset <dataset> --no-dry-run`,
        )}\``,
      )
      this.log()
      this.log(
        `👉 Learn more about schema and content migrations at ${styleText(
          'bold',
          'https://www.sanity.io/docs/schema-and-content-migrations',
        )}`,
      )
    }
  }

  private async assertNoSiblingMigration(destDir: string): Promise<void> {
    for (const extension of MIGRATION_SCRIPT_EXTENSIONS) {
      const script = `${destDir}.${extension}`
      try {
        await lstat(script)
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue
        throw error
      }
      this.error(`Migration path ${script} already exists. Pass a different title.`, {
        exit: exitCodes.USAGE_ERROR,
      })
    }
  }

  private async createMigrationFile(
    destDir: string,
    definitionFile: string,
    renderedTemplate: string,
  ): Promise<boolean> {
    const dirExists = await access(destDir)
      .then(() => true)
      .catch(() => false)
    if (dirExists) {
      const shouldOverwrite = await this.promptForOverwrite(destDir)
      if (!shouldOverwrite) return false
    }

    try {
      await mkdir(destDir, {recursive: true})
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      this.error(`Failed to create migration directory: ${message}`, {
        exit: exitCodes.RUNTIME_ERROR,
      })
    }

    try {
      await writeFile(definitionFile, renderedTemplate)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      this.error(`Failed to create migration file: ${message}`, {exit: exitCodes.RUNTIME_ERROR})
    }

    return true
  }

  private async createUnattendedMigration(
    destDir: string,
    definitionFile: string,
    renderedTemplate: string,
  ): Promise<boolean> {
    const migrationsDir = path.dirname(destDir)
    await mkdir(migrationsDir, {recursive: true})
    await this.assertNoSiblingMigration(destDir)
    const stagingDir = await mkdtemp(path.join(tmpdir(), 'sanity-migration-'))
    const stagedFile = path.join(stagingDir, 'template')

    try {
      try {
        await writeFile(stagedFile, renderedTemplate, {flag: 'wx'})
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        this.error(`Failed to create migration file: ${message}`, {exit: exitCodes.RUNTIME_ERROR})
      }
      try {
        await mkdir(destDir)
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
          this.error(`Migration path ${destDir} already exists. Pass a different title.`, {
            exit: exitCodes.USAGE_ERROR,
          })
        }
        throw error
      }
      try {
        // Publish the completed file without replacing a competing destination.
        await copyFile(stagedFile, definitionFile, constants.COPYFILE_EXCL)
      } catch (error) {
        await rmdir(destDir).catch(() => {})
        const message = error instanceof Error ? error.message : String(error)
        this.error(`Failed to create migration file: ${message}`, {exit: exitCodes.RUNTIME_ERROR})
      }
    } finally {
      await rm(stagingDir, {force: true, recursive: true}).catch(() => {})
    }

    return true
  }

  private async promptForDocumentTypes(): Promise<string> {
    return input({
      message:
        'Type of documents to migrate. You can add multiple types separated by comma (optional)',
    })
  }

  private async promptForOverwrite(destDir: string): Promise<boolean> {
    return confirm({
      default: false,
      message: `Migration directory ${styleText('cyan', destDir)} already exists. Overwrite?`,
    })
  }

  private async promptForTemplate(): Promise<{
    name: string
    template: (params: {documentTypes: string[]; migrationName: string}) => string
  }> {
    const templatesByName = Object.fromEntries(TEMPLATES.map((t) => [t.name, t]))
    const templateName = await select({
      choices: TEMPLATES.map((definedTemplate) => ({
        name: definedTemplate.name,
        value: definedTemplate.name,
      })),
      message: 'Select a template',
    })

    return templatesByName[templateName]!
  }

  private async promptForTitle(): Promise<string> {
    return input({
      message: 'Title of migration (e.g. "Rename field from location to address")',
      validate: (value) => {
        if (!value.trim()) {
          return 'Title cannot be empty'
        }

        return true
      },
    })
  }
}
