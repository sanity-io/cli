---
'@sanity/cli': patch
'@sanity/cli-build': patch
---

`sanity manifest extract`, `sanity schema deploy` and `sanity deploy` no longer write the built-in validation of `slug` fields to your schema as custom rules, which could make tools that validate against the stored schema fail on slugs. Redeploy your schema to get the corrected version.
