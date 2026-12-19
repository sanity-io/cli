---
'@sanity/cli': patch
---

Stack links and saved defaults no longer select a project in Blueprints mode, so CI requires `--project` when deployed resources identify zero or multiple projects.
