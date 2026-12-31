---
'@sanity/cli': patch
---

Limit Blueprint discovery to the current Git checkout. Outside Git, stop at the nearest package, Sanity CLI config, Blueprint manifest, or Stack link. Studio commands warn when they use Classic mode because the boundary excludes a parent Blueprint.
