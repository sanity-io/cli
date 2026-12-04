---
'@sanity/cli': patch
---

`sanity graphql undeploy --api` now resolves the dataset of the named API for Studio v6 workspaces configured with `unstable_sources`, instead of the dataset of another source in the same workspace
