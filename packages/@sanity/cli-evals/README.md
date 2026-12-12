# CLI agent evals

Use a dedicated Sanity eval project with two pre-deployed, project-scoped Blueprint Stacks.

| Case                         | Dataset resource names    | Stack ID environment variable                |
| ---------------------------- | ------------------------- | -------------------------------------------- |
| `datasets/single-dataset`    | `preview`                 | `SANITY_CLI_EVAL_SINGLE_DATASET_STACK_ID`    |
| `datasets/multiple-datasets` | `preview` and `editorial` | `SANITY_CLI_EVAL_MULTIPLE_DATASETS_STACK_ID` |

Set `SANITY_CLI_EVAL_PROJECT_ID` to the eval project ID and `SANITY_CLI_EVAL_AGENT_TOKEN` to a project-scoped token that can read those Stacks and read and write documents in the fixture datasets. Set the Stack ID for each case you want to run.

The runner defaults to staging at `https://api.sanity.work`. Set `SANITY_CLI_EVAL_API_HOST` to the API origin for a different environment.

Run from the repo root after `pnpm install`.

```sh
pnpm test:evals
```

This builds and packs the CLI once, then runs each case in classic and Blueprints targeting against the same datasets. Each mode gets a fresh workspace and its own tagged documents. Pass a case name to run the pair for that case. Use `--help` to list cases and options. If your cases use separate projects, run each case with its own project ID and token.

The runner tags each run's documents with `cliEvalRun` and records that ID in the report. Reap old eval documents separately on the fixture project's schedule, using `cliEvalRun` and their creation time.

The sandbox runs on macOS, Linux, and WSL2. Linux and WSL2 need `bubblewrap`, `socat`, `ripgrep`, and permission to create user namespaces. [Anthropic Sandbox Runtime](https://github.com/anthropics/sandbox-runtime)

To try a model, set `SANITY_CLI_EVALS_API_KEY` to your Anthropic or OpenRouter key and choose that provider.

```sh
pnpm test:evals datasets/multiple-datasets --provider openrouter
```

The terminal shows the targeting mode, each check, and how the model stopped. A model can reach its turn limit after completing the work. Compare runs with the same case, targeting mode, model, and turn budget. Reference failures and execution errors exit nonzero. Model scores are advisory.

To triage a failed run, open its `results.json` under `.evals/` at the repo root. The runner prints the path and saves each case's checks, prompt, and tool trace there.

## Contributing evals

Cover both classic and Blueprints targeting when a command depends on how the CLI resolves a project or dataset. Use the same user task, staging datasets, and outcome checks for both modes. The classic reference uses `--no-blueprints` and the local CLI config. The Blueprints reference uses `--blueprints` and the linked Stack. The model's system prompt asks for the matching flag.

Keep each command family's cases in `src/evals/<name>.evals.ts`. Add a dataset case to [`datasets.evals.ts`](src/evals/datasets.evals.ts) with the prompt, working directory, target Stack setting, starting datasets, and import file contents. Return CLI arguments from `reference` and named booleans from `check` using the documents before and after the run. The runner also checks for a successful call to the CLI tool.

Use `checkTargeting` with the commands that can complete the task and any additional commands that should take the targeting flag. `targetingMatched` checks the reference arguments or the model's `sanity` tool calls. Shell commands and help calls are outside that check.

Run `pnpm test:evals YOUR_CASE` to verify both reference workflows before trying a model.
