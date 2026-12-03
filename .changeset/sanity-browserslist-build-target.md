---
'@sanity/cli-build': minor
'@sanity/cli': minor
---

Studio v7 is now built for the `baseline` query in the installed `sanity` package's `browserslist` (Baseline 2026 with downstream browsers) instead of Vite's default target. Studios on `sanity` v6 or older keep Vite's default target, and a `build.target` or `build.cssTarget` in the `vite` option of `sanity.cli.ts` still takes precedence.
