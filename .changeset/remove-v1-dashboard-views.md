---
'@sanity/cli': minor
'@sanity/workbench-cli': minor
---

`unstable_defineView` and `unstable_defineService` now throw. Default-export a plain component from a view's `src` file, or a plain function from a web worker's `src` file. `sanity codemod dashboard-views-v1` migrates tile, asset source and web worker files.
