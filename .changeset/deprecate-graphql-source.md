---
'@sanity/cli-core': patch
'@sanity/cli': patch
---

Deprecate the `source` option for GraphQL APIs in `sanity.cli.ts`. Studio v7 removes workspace sources, so `sanity graphql deploy` and `sanity graphql undeploy --api` now warn when an API sets `source`. Configure each source as its own workspace and select it with `workspace` instead
