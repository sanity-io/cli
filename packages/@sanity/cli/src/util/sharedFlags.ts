import {Flags, type Interfaces} from '@oclif/core'
import {getCliExecutionContext} from '@sanity/cli-core/executionContext'

/**
 * Controls how the flag relates to CLI configuration:
 *
 * - `'override'` — The command falls back to CLI config (sanity.cli.ts) when the flag is not
 *   provided. The flag description automatically gets an " (overrides CLI configuration)" suffix,
 *   and `helpGroup` defaults to `'OVERRIDE'`.
 *
 * - `'specify'` — The command does NOT fall back to CLI config; the flag is simply how the user
 *   provides the value. No suffix is appended, and no default `helpGroup` is set.
 */
type FlagSemantics = 'override' | 'specify'

/**
 * Options accepted by the shared flag getters.
 * Locked properties (char, parse, name, helpValue) are excluded to ensure
 * consistent behavior across all commands.
 */
interface SharedFlagOptions {
  /**
   * Controls description suffix and default helpGroup.
   * @see {@link FlagSemantics}
   */
  semantics: FlagSemantics

  atLeastOne?: string[]
  dependsOn?: string[]
  description?: string
  env?: string
  exclusive?: string[]
  helpGroup?: string
  hidden?: boolean
  required?: boolean
}

const OVERRIDE_SUFFIX = ' (overrides CLI configuration)'

/**
 * Returns a `--project` / `-p` flag definition with a deprecated `--project-id` alias.
 *
 * Locked: flag name (`project`), char (`p`), `helpValue` (`<id>`), and parse (trims + validates non-empty).
 */
export function getProjectIdFlag(options: SharedFlagOptions) {
  const {description: baseDescription, helpGroup, semantics, ...rest} = options
  const isOverride = semantics === 'override'
  const description = (baseDescription ?? 'Project ID to use') + (isOverride ? OVERRIDE_SUFFIX : '')

  return {
    project: Flags.string({
      aliases: ['project-id'],
      deprecateAliases: true,
      description,
      helpGroup: helpGroup ?? (isOverride ? 'OVERRIDE' : undefined),
      helpValue: '<id>',
      ...rest,
      char: 'p',
      parse: async (input: string) => {
        const trimmed = input.trim()
        if (trimmed === '') {
          throw new Error('`--project` cannot be empty if provided')
        }
        return trimmed
      },
    }),
  }
}

/**
 * Returns an `--organization` flag definition.
 *
 * Locked: flag name (`organization`), `helpValue` (`<id>`), and parse (trims + validates non-empty).
 */
export function getOrganizationFlag(options: SharedFlagOptions) {
  const {description: baseDescription, helpGroup, semantics, ...rest} = options
  const isOverride = semantics === 'override'
  const description =
    (baseDescription ?? 'Organization ID to use') + (isOverride ? OVERRIDE_SUFFIX : '')

  return {
    organization: Flags.string({
      description,
      helpGroup: helpGroup ?? (isOverride ? 'OVERRIDE' : undefined),
      helpValue: '<id>',
      ...rest,
      parse: async (input: string) => {
        const trimmed = input.trim()
        if (trimmed === '') {
          throw new Error('`--organization` cannot be empty if provided')
        }
        return trimmed
      },
    }),
  }
}

/**
 * Returns a `--dataset` / `-d` flag definition.
 *
 * Locked: flag name (`dataset`), char (`d`), `helpValue` (`<name>`), and parse (trims + validates non-empty).
 */
export function getDatasetFlag(options: SharedFlagOptions) {
  const {description: baseDescription, helpGroup, semantics, ...rest} = options
  const isOverride = semantics === 'override'
  const description = (baseDescription ?? 'Dataset to use') + (isOverride ? OVERRIDE_SUFFIX : '')

  return {
    dataset: Flags.string({
      description,
      helpGroup: helpGroup ?? (isOverride ? 'OVERRIDE' : undefined),
      helpValue: '<name>',
      ...rest,
      char: 'd',
      parse: async (input: string) => {
        const trimmed = input.trim()
        if (trimmed === '') {
          throw new Error('`--dataset` cannot be empty if provided')
        }
        return trimmed
      },
    }),
  }
}

/**
 * Opt in to Blueprint-aware behavior for this invocation.
 */
export function getBlueprintsFlag(
  options: Pick<Interfaces.BooleanFlag<boolean>, 'description' | 'relationships'> = {},
): {blueprints: Interfaces.BooleanFlag<boolean>} {
  const flag = Flags.boolean({
    aliases: ['with-blueprints'],
    allowNo: true,
    deprecateAliases: true,
    description: 'Use Blueprints mode',
    hidden: true,
    ...options,
  })

  return {
    blueprints: {
      ...flag,
      get env() {
        return getCliExecutionContext() ? undefined : 'SANITY_CLI_BLUEPRINTS_ENABLED'
      },
    },
  }
}

/**
 * The `--blueprints` flag of `sanity dev`, `sanity build` and `sanity preview`, which use Blueprints
 * mode by default for a studio its blueprint declares.
 */
export function getStudioBlueprintsFlag() {
  return getBlueprintsFlag({
    description: 'Use the Blueprint the studio is in (the default when one is found)',
  })
}

export function getStudioCommandFlags() {
  return {
    ...getStudioBlueprintsFlag(),
    studio: Flags.string({
      description: 'Select a Studio by its Blueprint resource name',
      helpValue: '<resource-name>',
    }),
  }
}
