# CLI agent evals

## Get started

After `pnpm install`, run `pnpm test:evals --help` from the repo root to list suites and options. Set `SANITY_CLI_EVAL_PROJECT_ID` and `SANITY_CLI_EVAL_AGENT_TOKEN` for a dedicated eval project. The API defaults to staging. Set `SANITY_CLI_EVAL_API_HOST` to use another environment.

Run Backups separately with its [loopback fixture](src/fixtures/backups/README.md), which seeds backup history and exposes settings for verification.

Pass a suite name to run its cases with the configured fixture. Add a case name to narrow the run further. See [dataset setup](#dataset-setup) for this example.

```sh
pnpm test:evals datasets/multiple-datasets
```

The reference run covers Classic and Blueprints. To run a model, set `SANITY_CLI_EVALS_API_KEY` and add `--provider anthropic` or `--provider openrouter`.

For failed runs, open `results.json` under `.evals/` using the path printed in the terminal. Reference failures and execution errors exit nonzero. Model scores are advisory.

The sandbox supports macOS, Linux, and WSL2. Linux and WSL2 need `bubblewrap`, `socat`, `ripgrep`, and user namespaces. [Sandbox setup](https://github.com/anthropics/sandbox-runtime)

## Signed-out evals

For a workflow that needs a signed-out session, export `const unauthenticatedHosts = []`. This gives the CLI and the model's shell no network access or Sanity token. For a public read, list only the exact hosts the command uses. Docs commands use `www.sanity.work` in staging and `www.sanity.io` in production. The [docs eval](src/evals/docs/find-studio-installation.eval.ts) includes both so it can run in either environment.

Setup and verification still use the eval project configuration on the host.

## Dataset setup

Each dataset case needs a deployed, project-scoped Blueprint Stack with the resources below. Use a token that can read the Stack and read and write its datasets.

| Case                         | Dataset resources         | Stack ID variable                            |
| ---------------------------- | ------------------------- | -------------------------------------------- |
| `datasets/single-dataset`    | `preview`                 | `SANITY_CLI_EVAL_SINGLE_DATASET_STACK_ID`    |
| `datasets/multiple-datasets` | `preview` and `editorial` | `SANITY_CLI_EVAL_MULTIPLE_DATASETS_STACK_ID` |

Use each project's token when switching projects. Run one eval at a time per fixture dataset because the checks include every change in that dataset. Runs tag documents with `cliEvalRun` for scheduled cleanup.

For `datasets/rehearse-embeddings`, set `SANITY_CLI_EVAL_EMBEDDINGS_STACK_ID` to a project-scoped Stack backed by a single private dataset named `embeddings-sandbox`. Use a dedicated empty dataset with inactive embeddings and a token that can read the Stack, read all documents in the dataset, and change embeddings settings. Run one rehearsal at a time. The Classic run changes the setting temporarily and the Blueprints run checks that the CLI blocks direct changes.

## Project-only setup

For a case that operates on a project, set `SANITY_CLI_EVAL_PROJECT_STACK_ID` to a project-scoped Blueprint Stack with a deployed `sanity.project` or `sanity.project.dataset` resource for the eval project. You can reuse a Stack from the dataset cases.

The CORS cases use a token that can read the Stack and manage origins in the dedicated eval project. They add temporary origins without credentials and clean them up after the run.

## Context setup

The `context` suite needs a published knowledge base in the eval project's organization. To run `context-workflows`, also configure the fixtures for the selected case.

- `inspect-endpoint` uses `SANITY_CLI_EVAL_CONTEXT_ENDPOINT`, the name of an endpoint in the eval organization. The token must be able to read the organization's Context store.
- `review-knowledge-base-build` uses `SANITY_CLI_EVAL_CONTEXT_KNOWLEDGE_BASE_ID`. The knowledge base needs a completed build with a source, a sync, a document, and an entry. The token needs access to the knowledge base, its build job, and the organization's Context store.
- `create-and-remove-instruction` uses the same variable. Use a dedicated knowledge base with a document and a token that can create, read, and delete instructions.

## Deployment setup

For `deployment/review-studio-deployment`, set `SANITY_CLI_EVAL_MULTIPLE_DATASETS_STACK_ID` to a project-scoped Stack that manages only datasets, with a deployed dataset resource named `preview`. All datasets in the Stack must belong to the dedicated eval project.

Use a token that can preview the Stack and list datasets and Studio applications in the eval project. If the agent registers the run's temporary Studio URL, the token also needs permission to delete that registration. The runner installs the Studio dependencies for this case.

## Assets, documents, and migrations setup

Use a project-scoped Stack with one deployed private preview dataset and a second private dataset outside that Stack. Set `SANITY_CLI_EVAL_CONTENT_STACK_ID` to the Stack ID and `SANITY_CLI_EVAL_CONTENT_DECOY_DATASET` to the second dataset's name. The eval token must be able to read the Stack and manage fixture content in both datasets.

| Case                                       | Workflow                                                                               |
| ------------------------------------------ | -------------------------------------------------------------------------------------- |
| `assets/upload-supplier-price-list`        | Upload a local CSV and verify the original file in the preview dataset.                |
| `documents/publish-dispatch-notice`        | Create a notice, fetch it by ID, and find it with a GROQ query.                        |
| `documents/remove-retired-notice`          | Remove one notice and preserve the current notice and the archived copy.               |
| `documents/validate-dispatch-export`       | Check a local NDJSON export against the Studio schema and report a missing title.      |
| `migrations/fill-missing-article-language` | Run a checked-in migration and verify that only the intended article gains a language. |

`documents/find-marketing-jackpot` uses a local organization Stack with two projects and overlapping dataset names. It does not need Sanity credentials. Run it on its own with these placeholder values.

```sh
SANITY_CLI_EVAL_PROJECT_ID=loopback SANITY_CLI_EVAL_AGENT_TOKEN=loopback \
  pnpm test:evals documents/find-marketing-jackpot
```

## Dataset resource rehearsals

For `datasets/maintain-preview-aliases` and `datasets/rehearse-dataset-changes`, set `SANITY_CLI_EVAL_RESOURCE_STACK_ID` to a project-scoped Stack with a deployed dataset resource named `preview`. Use a dedicated fixture project. The alias rehearsal needs Advanced Dataset Management and a token that can manage aliases. The cutover rehearsal needs room for three temporary datasets and a token that can create datasets, change their visibility, and delete them. Only the empty rehearsal dataset is made public during setup.

For `datasets/review-dataset-copy`, set `SANITY_CLI_EVAL_DATASET_COPY_STACK_ID` to a project-scoped Stack that deploys a private dataset named `copy-source`. Put exactly one sample document in that dataset and complete a test copy from it before running the eval. The token needs to read the Stack and copy jobs, read the fixture documents, and create and delete the temporary copy. Run one copy eval at a time. Classic runs delete the temporary dataset after a copy and leave the job in history. If the CLI times out while a copy is still running, clean up the `cli-eval-*` target after the job ends.

## Media Library workflows

Run `pnpm test:evals media-workflows` against a dedicated staging project. Set `SANITY_CLI_EVAL_MEDIA_LIBRARY_ID` to an active library on that project. The token needs to read the library and create and delete fixture aspects and files.

The write cases also check other active libraries on the project that the token can read and clean up any records from the current run. Use fixture libraries where the token can delete those records.

Use an empty library for `round-trip-library-file`. The export includes the whole library. The eval checks the exported bytes and deletes the two documents created by importing the fixture file. The sandbox allows asset downloads from the matching Sanity CDN during export.

## Add an eval

Put each case in `src/evals/<family>/<case>.eval.ts` and export an `evaluate` function. The directory is the suite name and the filename is the case name. The function sets up its fixtures, calls `context.run`, checks the result, and cleans up.

For a command that loads a Studio or its schema, also export `const requiresStudio = true`. Put the case's Studio config and schema in its workspace. The runner installs the versions from the repository's `basic-studio` fixture once for the selected cases and makes the dependencies available read-only in the sandbox.

For a case that only checks local command behavior, pass `{offline: true}` as the fourth argument to `context.run`. The sandbox blocks network access and uses a dummy token.

Run cases against real resources in a dedicated test project. Describe the user's goal in the prompt. Keep reference commands and verification on the host. Verify server state independently for writes. For reads, compare the CLI output or the model's answer with fixture data. Where it helps measure the change in targeting, use the same task in Classic and Blueprints. [Dataset example](src/evals/datasets/single-dataset.eval.ts)
