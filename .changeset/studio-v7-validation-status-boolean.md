---
'@sanity/cli': patch
---

The `studio-v7` codemod now reports each `useValidationStatus` call that passes the `requirePublishedReferences` boolean, which Studio v7 ignores, and suggests `{listener: 'document'}` where validation should react to unsaved edits.
