import {exitCodes, type Output} from '@sanity/cli-core'
import {confirm} from '@sanity/cli-core/ux'

/**
 * Warns, and confirms unless `yes`, before a deploy moves an externally hosted application to Sanity hosting.
 * @internal
 */
export async function confirmMoveToSanityHosting({
  output,
  title,
  warn,
  yes,
}: {
  output: Output
  title: string
  warn: (message: string) => void
  yes: boolean
}): Promise<void> {
  warn(
    `"${title}" is hosted externally. ` +
      'This deploy moves it to Sanity hosting and keeps its id, so pins and links keep working. ' +
      'It cannot be moved back. ' +
      'Pass --yes to skip this confirmation.',
  )

  if (yes) return

  const proceed = await confirm({
    default: false,
    message: `Move "${title}" to Sanity hosting?`,
  })

  if (!proceed) {
    output.error(`Deploy cancelled. "${title}" is unchanged.`, {exit: exitCodes.USER_ABORT})
  }
}
