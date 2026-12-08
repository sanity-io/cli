---
'@sanity/cli-build': minor
'@sanity/cli': minor
---

When `sanity build` or `sanity deploy` fails because an import names an export that Studio v7 moved or removed, the error now says where the export moved, or that it was removed, and links to the Studio v7 migration help. This needs a `sanity` version that ships its list of export changes.
