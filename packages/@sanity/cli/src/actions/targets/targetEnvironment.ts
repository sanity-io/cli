import {CLIError} from '@oclif/core/errors'
import {exitCodes} from '@sanity/cli-core'
import {getCliExecutionContext} from '@sanity/cli-core/executionContext'

export function readTargetEnvironment(name: 'SANITY_CLI_DATASET' | 'SANITY_CLI_PROJECT_ID') {
  if (getCliExecutionContext()) return

  const value = process.env[name]?.trim()
  if (value === '') {
    throw new CLIError(`${name} cannot be empty. Set it to a target value or unset it.`, {
      exit: exitCodes.USAGE_ERROR,
    })
  }
  return value
}
