---
'@sanity/cli': patch
---

Limit Blueprint discovery to the current Git checkout. Outside Git, stop at the nearest package, Sanity CLI config, Blueprint manifest, or Stack link. Studio build, dev, preview, and direct deploy warn when they run in Classic mode with a Blueprint above the project boundary. Studios that use resource discovery stop early if that boundary excludes their Blueprint.
