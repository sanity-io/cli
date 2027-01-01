---
"@sanity/cli": minor
---

In Blueprints mode, choose a dataset even when the Stack has only one. Dataset pickers show live Stack datasets first. If you supply a dataset, the project picker shows Stack projects that deploy it first.

If a script enables Blueprints mode and relied on a single Stack dataset, update it before upgrading. Commands that need a dataset now exit with code 2 when it is missing. Use `--dataset <name>` or set `SANITY_CLI_DATASET`. For `sanity datasets export`, you can also pass the dataset as the first argument. For `sanity migrations run`, pass `--project <project-id>` together with `--dataset <name>`.
