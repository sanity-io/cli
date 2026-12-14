---
'@sanity/cli': patch
'create-sanity': patch
---

fix(init): start new projects on Sanity Studio v7 on every init path

Running init inside a Next.js app now installs `sanity` and `@sanity/vision` 7 instead of 5, and raises `react` and `react-dom` to 19.3.1, the version Studio v7 needs, when the app is on an older React 19. `next-sanity` now installs in the same step as `sanity`, so an app already on an older `next-sanity` is upgraded instead of failing, and the yarn install no longer fails, or loosens the app's existing ranges, while adding `next-sanity`'s peer dependencies. The `media-library-config` template starts on `sanity` 7. The Shopify and Page Builder templates now use plugin versions that support Studio v7, so installing them with npm no longer fails with a peer dependency conflict.
