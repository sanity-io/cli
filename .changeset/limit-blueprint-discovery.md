---
'@sanity/cli': patch
---

Limit Blueprint discovery to the current Git checkout. Outside Git, stop at the nearest package, Sanity CLI config, Blueprint manifest, or Stack link. Studio commands and deploys with `--blueprints` warn when that boundary excludes a parent Blueprint.
