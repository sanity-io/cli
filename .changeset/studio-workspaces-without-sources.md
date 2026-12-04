---
'@sanity/cli-core': patch
'@sanity/cli': patch
---

`sanity debug` and `sanity graphql deploy` now read Studio workspaces directly, so they work with Studio v7 workspaces, which have no sources
