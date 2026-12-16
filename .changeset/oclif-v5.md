---
'@sanity/cli': patch
'@sanity/cli-build': patch
'@sanity/cli-core': patch
'@sanity/cli-test': patch
---

Upgrade to oclif 5 (`@oclif/core` 5, `@oclif/plugin-help` 7, `@oclif/plugin-not-found` 4). The `sanity` CLI requires `@sanity/runtime-cli` 17.28.3 and `@sanity/workflows-cli` 0.42.0 or later, so the CLI and its plugins share one oclif copy. `@sanity/cli-test` accepts `@oclif/core` 4 or 5. When a `sanity functions` or `sanity blueprints` command fails with `--json`, the exit code is now the error's own code (for example 2) instead of 1.
