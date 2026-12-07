---
'@sanity/cli': patch
---

`sanity workflows` now uses Workflows 0.40. The deprecated `--media-library-id` flag is removed; use `--workflow-resource media-library:<id>` instead. The deprecated `--tag` and `--all-tags` aliases are removed too; use `--partition` and `--all-partitions`.
