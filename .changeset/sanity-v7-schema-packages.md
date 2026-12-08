---
'@sanity/cli': patch
'@sanity/cli-build': patch
'@sanity/workbench-cli': patch
---

Accept Studio v7 versions of `@sanity/types`, `@sanity/schema`, `@sanity/util` and `@sanity/validation` alongside v6 (`^6.28.0 || ^7.0.0`), so a v7 Studio doesn't install extra v6 copies of them for the CLI.
