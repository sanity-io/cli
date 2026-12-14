# CLI agent evals

## Get started

After `pnpm install`, run `pnpm test:evals --help` from the repo root to list cases and options. Set `SANITY_CLI_EVAL_PROJECT_ID` and `SANITY_CLI_EVAL_AGENT_TOKEN` for a dedicated eval project. The API defaults to staging. Set `SANITY_CLI_EVAL_API_HOST` to use another environment.

Set up the case's fixtures, then run its reference commands. This example uses [dataset setup](#dataset-setup).

```sh
pnpm test:evals datasets/multiple-datasets
```

The reference run covers Classic and Blueprints. To run a model, set `SANITY_CLI_EVALS_API_KEY` and add `--provider anthropic` or `--provider openrouter`.

For failed runs, open `results.json` under `.evals/` using the path printed in the terminal. Reference failures and execution errors exit nonzero. Model scores are advisory.

The sandbox supports macOS, Linux, and WSL2. Linux and WSL2 need `bubblewrap`, `socat`, `ripgrep`, and user namespaces. [Sandbox setup](https://github.com/anthropics/sandbox-runtime)

## Dataset setup

Each dataset case needs a deployed, project-scoped Blueprint Stack with the resources below. Use a token that can read the Stack and read and write its datasets.

| Case                         | Dataset resources         | Stack ID variable                            |
| ---------------------------- | ------------------------- | -------------------------------------------- |
| `datasets/single-dataset`    | `preview`                 | `SANITY_CLI_EVAL_SINGLE_DATASET_STACK_ID`    |
| `datasets/multiple-datasets` | `preview` and `editorial` | `SANITY_CLI_EVAL_MULTIPLE_DATASETS_STACK_ID` |

Use each project's token when switching projects. Run one eval at a time per fixture dataset because the checks include every change in that dataset. Runs tag documents with `cliEvalRun` for scheduled cleanup.

## Add an eval

Put command-family cases in `src/evals/<name>.evals.ts` and their setup in `src/fixtures/`. When targeting matters, cover Classic and Blueprints with the same task and outcome checks. [Dataset example](src/evals/datasets.evals.ts)
