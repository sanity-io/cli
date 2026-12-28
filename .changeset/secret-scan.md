---
'@sanity/cli-build': minor
'@sanity/cli-core': minor
'@sanity/cli': minor
---

`sanity build` and `sanity deploy` now warn when a public environment variable or the build output contains what looks like an API token or other secret. The check matches a handful of common token formats, such as Sanity, GitHub, AWS and Stripe keys. It can miss secrets in other formats, and a build without warnings isn't guaranteed to be free of secrets. To allow specific variables to hold secrets, for example in a private deployment, list them in `secretScan.allowEnvironmentVariables` in `sanity.cli.ts`. Set `secretScan.onDetect` to `'fail'` to stop the build instead of warning when a token is detected.
