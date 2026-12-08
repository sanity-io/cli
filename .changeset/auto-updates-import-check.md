---
'@sanity/cli-build': patch
'@sanity/cli': patch
'@sanity/workbench-cli': patch
---

`sanity build` and `sanity deploy` with auto-updates now fail on an import from `sanity`, or another auto-updated package, that the installed version doesn't export, with the same `MISSING_EXPORT` error as a build without auto-updates. When the export was removed or moved, the error says where to import it from now, with or without auto-updates.
