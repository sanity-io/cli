---
'@sanity/cli': minor
---

Add the migrations of the `studio-v7` codemod: it moves imports of exports Studio v7 moved, renames references to renamed exports, swaps removed exports for their direct replacements, drops unused imports of removed exports, and updates `sanity.config` options v7 changes. It asks whether the studio uses scheduled publishing, upgrades `sanity` and related packages, and ends with a report of what's left to do, also written to `sanity-v7-migration.json`.
