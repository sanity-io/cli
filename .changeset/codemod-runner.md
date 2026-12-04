---
'@sanity/cli': minor
---

`sanity codemod` can now run without prompts: pass answers with `--option key=value`, and add `--json` for a single machine-readable result. A file the transform can't process now fails the run instead of being skipped.
