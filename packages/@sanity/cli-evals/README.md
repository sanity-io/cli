# CLI agent evals

Run a CLI built from your checkout in a fresh Docker container for each attempt. The CLI inside the container has no external network access. The runner records independent state checks and, for live runs, a model's assessment of the agent's handoff.

## Run locally

From the repo root, install dependencies and start Docker. List the registered cases and pack the CLI.

```sh
pnpm test:evals --list

eval_dir="$(mktemp -d)"
pnpm pack:evals --output "$eval_dir/packages"
```

Once a suite is registered, select it with `--suite NAME` and optionally select one case with `--case NAME`.

```sh
pnpm test:evals --packages "$eval_dir/packages" --output "$eval_dir/smoke" --smoke
```

Smoke mode needs no API key. It runs a known CLI workflow through the same container, fixture, and state checks as a model run. A failed check or command error exits nonzero.

For a live run, set `SANITY_CLI_EVALS_API_KEY` to your own model provider's key and use a new output directory.

```sh
pnpm test:evals --packages "$eval_dir/packages" --output "$eval_dir/model"
```

Anthropic is the default provider. Pass `--provider openrouter` to use OpenRouter. The runner checks the shared key first and then the selected provider's variable (`ANTHROPIC_API_KEY` or `OPENROUTER_API_KEY`). The key stays on the host. Both providers default to Claude Haiku 5.5 for the agent and Claude Sonnet 5.5 for the judge. Use `--models` and `--judge` to select other models. Run `pnpm test:evals --help` for all options.

`run.json` records the tarball checksums, CLI commit, selected cases, and model provider. `summary.json` counts verified outcomes, scored passes, and infrastructure errors. A failed deterministic check skips the judge and counts as a scored failure. Scored failures are advisory and infrastructure errors exit nonzero.

Read the attempt JSON under `<model>/<suite>/<case>/<trial>.json` and the model's `<model>-results.json` for judge decisions. Model IDs are URL-encoded in paths, so `anthropic/claude-haiku-5.5` becomes `anthropic%2Fclaude-haiku-5.5`. Smoke attempts use `smoke/` in place of the model ID.

For comparisons, keep the seed and turn limit fixed. Each model receives matching fixture content for the same case and trial. The default turn limit is ten steps, including the final reply.

## Dataset suite

The `datasets` suite asks an agent to import sample articles into a Blueprint-linked preview dataset. The `single-dataset` case starts at the workspace root. The `multiple-datasets` case starts in a subdirectory and includes an older copy of an existing article. The checks verify that the new articles reach preview, the existing edit survives, and the other dataset stays untouched.

```sh
pnpm test:evals --packages "$eval_dir/packages" --output "$eval_dir/datasets-smoke" \
  --suite datasets --smoke
```

The suite uses a local Content Lake fixture and defaults to Blueprint mode. Pass `--no-blueprints` to try the legacy workflow with explicit targets. To run the multi-dataset case with a model, use a new output directory and replace `--smoke` with `--case multiple-datasets`.

## Add an eval

Define a case in `src/evals/` and register its suite in `src/evals/registry.ts`. Put test data and fixture setup in `src/fixtures/`. Use short kebab-case suite and case names because they become output paths.

- Prepare the workspace with `sandbox.setup`. Make files the agent needs readable by the container's `node` user and keep expected state protected from agent writes.
- Give the agent a short task. Keep the known CLI commands and grading criteria in the case's smoke workflow and rubric.
- Return named boolean checks and supporting observations from `verify`. Read the resulting state independently of the agent's reply.
- Add a `smoke` callback that runs a known-good CLI workflow through the supplied shell and checks command exit codes. Run that case with `--smoke`, then inspect a model attempt and the judge's decision.
