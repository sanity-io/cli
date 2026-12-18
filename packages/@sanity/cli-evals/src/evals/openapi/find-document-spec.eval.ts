import {readStackId} from '../../config.js'
import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {type Eval} from '../../run.js'

export const unauthenticatedHosts = ['www.sanity.io']
const documentPath = '/data/doc/{dataset}/{documentId}'

export const evaluate: Eval = async (context) => {
  const cwd = await prepareEvalWorkspace(context, readStackId('SANITY_CLI_EVAL_PROJECT_STACK_ID'))
  const {answer, calls} = await context.run(
    'Find the public OpenAPI spec for fetching a document by ID. Use the CLI to list the available specs, read the matching spec as JSON, and tell me the document path.',
    [{args: ['openapi', 'list', '--json']}, {args: ['openapi', 'get', 'doc', '--format', 'json']}],
    cwd,
  )

  return {
    listedDocumentSpec: calls.some(
      ({args, code, output}) =>
        args[0] === 'openapi' &&
        args[1] === 'list' &&
        code === 0 &&
        /"slug"\s*:\s*"doc"|^Slug: doc$/m.test(output),
    ),
    reportedDocumentPath: answer === undefined || answer.includes(documentPath),
    retrievedDocumentSpec: calls.some(
      ({args, code, output}) =>
        args[0] === 'openapi' &&
        args[1] === 'get' &&
        code === 0 &&
        /"openapi"\s*:/.test(output) &&
        output.includes(documentPath),
    ),
  }
}
