---
"@sanity/cli": patch
---

`sanity doctor` now recognizes Sanity projects by their `sanity.config`, `sanity.cli`, or Blueprint file, so Blueprint-only projects get full diagnostics. Outside a project, it says which files it looks for. The output now also uses consistent wording and sentence-case check titles.
