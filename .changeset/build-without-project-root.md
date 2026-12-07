---
'@sanity/cli-build': patch
---

Fix `sanity blueprints deploy` failing with "No project root found" for applications, Media Library configs, and Dashboard configurations whose directory has no `sanity.config.*` or `sanity.cli.*`. The project root is now resolved only when schema extraction is enabled
