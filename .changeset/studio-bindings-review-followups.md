---
"@sanity/cli": patch
"@sanity/cli-core": patch
---

Keep scripts running after Blueprint resource discovery in `sanity exec` when they use optional process messaging. Let Studio workers retry failed binding lookups and receive messages sent while they start.

Preserve the usage exit code for classic Studio discovery errors in `manifest extract`. Allow `datasets export` and `media import` to continue after project selection when the Studio has no CLI config.
