---
'@sanity/cli-build': patch
---

Widen the `sanity` peer dependency range to accept v7 prereleases (`^6.25.0 || ^7.0.0-0`), so installing `sanity@next-major` no longer warns about an unmet peer
