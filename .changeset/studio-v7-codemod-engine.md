---
'@sanity/cli': minor
---

The `studio-v7` codemod updates imports, `sanity.config` options and Sanity packages for Studio v7, keeps legacy scheduled publishing for the workspaces that use it, and stops before upgrading a package across a major version. It ends with a report of what's left to do, also written to `sanity-v7-migration.json`.
