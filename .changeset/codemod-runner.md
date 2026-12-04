---
'@sanity/cli': minor
---

`sanity codemod` takes a codemod's answers with `--option key=value`, so it can run without prompts in CI or from an agent; `sanity codemod` lists the answers each codemod takes. It now also transforms files in projects whose `.gitignore` re-includes a path with `!` (such as `!.env.example`), which used to make every file look ignored, and it runs jscodeshift 17, the version its codemods are tested with.
