---
'@sanity/cli-build': minor
'@sanity/cli-core': minor
'@sanity/cli': minor
---

Add the `SANITY_PUBLIC_` prefix for environment variables that are bundled into studios and apps. The `SANITY_STUDIO_` and `SANITY_APP_` prefixes still work but are deprecated, and `sanity build`, `sanity deploy` and `sanity dev` now list the variables that use them. After renaming a variable, code that reads it as `process.env.SANITY_STUDIO_*` or `process.env.SANITY_APP_*` keeps working until the next major version. Code that reads it from `import.meta.env` needs the new name.
