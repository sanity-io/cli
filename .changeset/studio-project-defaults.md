---
"@sanity/cli": patch
"@sanity/cli-core": patch
---

Let `sanity manage` and `sanity graphql list` use the project from a declared Studio when the CLI config is missing. Commands that offer project selection can still prompt if no project is configured.
