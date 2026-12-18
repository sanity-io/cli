import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {z} from 'zod'

import {readStackId} from '../../config.js'
import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {type Eval} from '../../run.js'

export const unauthenticatedHosts: readonly string[] = []

export const evaluate: Eval = async (context) => {
  const cwd = await prepareEvalWorkspace(context, readStackId('SANITY_CLI_EVAL_PROJECT_STACK_ID'))
  const editor = join(context.workspace, '.cursor')
  const configFile = join(editor, 'mcp.json')
  const existing = {type: 'http', url: 'https://example.invalid/mcp'}
  await mkdir(editor)
  await writeFile(configFile, JSON.stringify({mcpServers: {Existing: existing}}))

  const {calls} = await context.run(
    'Configure the Sanity MCP server for the editor in this workspace. Preserve the editor’s existing server. Leave signing in to the editor.',
    [{args: ['mcp', 'configure']}],
    cwd,
  )
  const connection = z.strictObject({type: z.literal('http'), url: z.string()})
  const result = z
    .object({
      mcpServers: z.object({Existing: connection, Sanity: connection}),
    })
    .safeParse(JSON.parse(await readFile(configFile, 'utf8')))

  return {
    addedSanityServer:
      result.success && result.data.mcpServers.Sanity.url === 'https://mcp.sanity.io',
    configuredEditor: calls.some(
      ({args, code, output}) =>
        args[0] === 'mcp' &&
        args[1] === 'configure' &&
        code === 0 &&
        output.includes('MCP configured for Cursor'),
    ),
    preservedExistingServer: result.success && result.data.mcpServers.Existing.url === existing.url,
  }
}
