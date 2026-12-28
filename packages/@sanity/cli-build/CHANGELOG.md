# Changelog

## 7.9.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v7.8.0...cli-build-v7.9.0)

_2026-12-28_

### Features

- **build:** warn about secrets in public environment variables and build output ([#2647](https://github.com/sanity-io/cli/pull/2647)) ([3e1646f](https://github.com/sanity-io/cli/commit/3e1646f06a083af6f1cb8f53bfb0bb1aba4f5b3e))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.21.0

## 7.8.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v7.7.5...cli-build-v7.8.0)

_2026-12-22_

### Features

- `sanity dev`, `sanity build` and `sanity preview` now resolve `@sanity/blueprints/discovery` lookups from the deployed Stack for a studio that its blueprint declares with `defineStudio`. Such a studio no longer needs a `sanity.cli.ts`. ([#2575](https://github.com/sanity-io/cli/pull/2575)) ([cb5cd71](https://github.com/sanity-io/cli/commit/cb5cd7165136d974481ee1acf38d38c9e789c01e))

### Bug Fixes

- **build:** state clearly that bundled environment variables are public ([#2646](https://github.com/sanity-io/cli/pull/2646)) ([5566a1a](https://github.com/sanity-io/cli/commit/5566a1a8720b98b2e6bec905811ea8fea566a721))
- **cli-build:** stop the invalid rolldown option warning on build ([#2572](https://github.com/sanity-io/cli/pull/2572)) ([9d294c1](https://github.com/sanity-io/cli/commit/9d294c1673e839ec91396c715dbf944b803cecc4))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.20.0
    - @sanity/workbench-cli bumped to 2.25.0

## 7.7.5

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v7.7.4...cli-build-v7.7.5)

_2026-12-15_

### Bug Fixes

- **deps:** update dependency chokidar to v6 ([#2544](https://github.com/sanity-io/cli/pull/2544)) ([fbab658](https://github.com/sanity-io/cli/commit/fbab65822af2c70f9e7c8da0fadb92617111de63))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.24.1
    - @sanity/cli-core bumped to 3.19.1

## 7.7.4

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v7.7.3...cli-build-v7.7.4)

_2026-12-11_

### Bug Fixes

- Add `--json` output to `sanity dev` ([#2387](https://github.com/sanity-io/cli/pull/2387)) ([a199113](https://github.com/sanity-io/cli/commit/a199113c55d39606e95725aa2fa3b38108d6d608))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.24.0

## 7.7.3

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v7.7.2...cli-build-v7.7.3)

_2026-12-08_

### Bug Fixes

- **deps:** allow v7 of @sanity/types, @sanity/schema, @sanity/util and @sanity/validation ([#2482](https://github.com/sanity-io/cli/pull/2482)) ([477dd8d](https://github.com/sanity-io/cli/commit/477dd8d3ee44efbe56847ac017d5585e609c1158))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.23.1

## 7.7.2

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v7.7.1...cli-build-v7.7.2)

_2026-12-07_

### Bug Fixes

- **cli-build:** add missing changeset for #2402 ([#2428](https://github.com/sanity-io/cli/pull/2428)) ([7bac805](https://github.com/sanity-io/cli/commit/7bac805f0406493b931d4a1ed71b22618aab63d2))

## 7.7.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v7.7.0...cli-build-v7.7.1)

_2026-12-04_

### Bug Fixes

- add changeset for the CDN stylesheet version fix ([#2385](https://github.com/sanity-io/cli/pull/2385)) ([8ec9aaf](https://github.com/sanity-io/cli/commit/8ec9aaf27f5ea650d7eb438a9ac32497094ae997))

## 7.7.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v7.6.1...cli-build-v7.7.0)

_2026-12-03_

### Features

- **build:** target the browsers that sanity v7 declares for studio v7 builds ([#2361](https://github.com/sanity-io/cli/pull/2361)) ([ca78733](https://github.com/sanity-io/cli/commit/ca787335dfdbb13f7471fab15510304375fa6c91))

## 7.6.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v7.6.0...cli-build-v7.6.1)

_2026-12-03_

### Bug Fixes

- **cli-build:** accept sanity v7 prereleases in peer dependency range ([#2370](https://github.com/sanity-io/cli/pull/2370)) ([17b4c71](https://github.com/sanity-io/cli/commit/17b4c71e8bc87daa404659a342413f392727b371))
- **deps:** update dependency @rolldown/plugin-babel to ^0.3.2 ([#2350](https://github.com/sanity-io/cli/pull/2350)) ([98fbc4b](https://github.com/sanity-io/cli/commit/98fbc4b8c0dd8d0ee595108608071e87454716b3))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.22.1

## 7.6.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v7.5.1...cli-build-v7.6.0)

_2026-11-27_

### Features

- **cli:** build and preview dashboard configurations ([#2262](https://github.com/sanity-io/cli/pull/2262)) ([60dafb5](https://github.com/sanity-io/cli/commit/60dafb5b385c3f804ef197701a4879514448985b))
- **cli-build:** let installed sanity raise react and styled-components minimums ([#2297](https://github.com/sanity-io/cli/pull/2297)) ([8ef0d95](https://github.com/sanity-io/cli/commit/8ef0d95de31faf38552a4e0c3fc99dafeaed35f2))
- **cli-core:** load studio schema and manifest helpers through sanity/cli getStudioCliTooling ([#2313](https://github.com/sanity-io/cli/pull/2313)) ([613ec7b](https://github.com/sanity-io/cli/commit/613ec7b3b8e705ab2ab01b6f4b7166248bb205f3))

### Bug Fixes

- **deps:** update sanity-tooling ([#2300](https://github.com/sanity-io/cli/pull/2300)) ([ba0ec2e](https://github.com/sanity-io/cli/commit/ba0ec2ea73ceabf64b43f7e1eb77a1ec92b5f6cd))
- **deps:** update dependency dompurify to ^3.5.0 ([#2304](https://github.com/sanity-io/cli/pull/2304)) ([93c9e33](https://github.com/sanity-io/cli/commit/93c9e33cc234f49edd9d515af5fe65f6a2f3ae54))
- **build:** preconnect to the project API host in the studio document ([#2299](https://github.com/sanity-io/cli/pull/2299)) ([c39ea2c](https://github.com/sanity-io/cli/commit/c39ea2cb0904078ee79347d6316843c4d11f707c))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.21.0
    - @sanity/cli-core bumped to 3.17.0

## 7.5.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v7.5.0...cli-build-v7.5.1)

_2026-11-24_

### Bug Fixes

- **auto-updates:** round the module URL timestamp to 60 seconds ([#2136](https://github.com/sanity-io/cli/pull/2136)) ([d271d6a](https://github.com/sanity-io/cli/commit/d271d6aaa06dd89592ceb1590877b73f00190030))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.19.1

## 7.5.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v7.4.0...cli-build-v7.5.0)

_2026-11-20_

### Features

- use any image as app.icon in sanity.cli.ts ([#2252](https://github.com/sanity-io/cli/pull/2252)) ([d888323](https://github.com/sanity-io/cli/commit/d88832341bedb1ad198b57026039d28fdb2037ce))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.16.0
    - @sanity/workbench-cli bumped to 2.19.0

## 7.4.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v7.3.0...cli-build-v7.4.0)

_2026-11-19_

### Features

- **cli-build:** add generate schema event listeners ([#2210](https://github.com/sanity-io/cli/pull/2210)) ([ab6d722](https://github.com/sanity-io/cli/commit/ab6d722db87a05991c9102d4e180ddf148e24e8e))
- **cli-build:** accept resource bindings during studio build ([#2230](https://github.com/sanity-io/cli/pull/2230)) ([7c787d1](https://github.com/sanity-io/cli/commit/7c787d16232b40e517247e0cd515aaefd5cee2a4))

### Bug Fixes

- **deps:** update dependency dompurify to ^3.4.18 ([#2212](https://github.com/sanity-io/cli/pull/2212)) ([0cdbcb5](https://github.com/sanity-io/cli/commit/0cdbcb50efca2dce8f8fe2e7b7ef1db44b5fd79d))
- **deps:** update sanity-tooling ([#2221](https://github.com/sanity-io/cli/pull/2221)) ([ff30dc4](https://github.com/sanity-io/cli/commit/ff30dc4d75c0ca6661a970feea632cce6254980e))

## 7.3.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v7.2.2...cli-build-v7.3.0)

_2026-11-17_

### Features

- **workbench-cli:** show app details on dev ([#2149](https://github.com/sanity-io/cli/pull/2149)) ([d96fbe4](https://github.com/sanity-io/cli/commit/d96fbe4d938ec2985b14097adf6661b36ea2ed0b))

### Bug Fixes

- **cli-build:** replace sanity schema upload with @sanity/schema ([#2207](https://github.com/sanity-io/cli/pull/2207)) ([d02ec30](https://github.com/sanity-io/cli/commit/d02ec30685285f52372ca86d8add28a17d11e35b))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.18.0

## 7.2.2

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v7.2.1...cli-build-v7.2.2)

_2026-11-17_

### Bug Fixes

- **deps:** update react monorepo to ^19.3.1 ([#2192](https://github.com/sanity-io/cli/pull/2192)) ([2cb7c7a](https://github.com/sanity-io/cli/commit/2cb7c7af9f23d931c6480bfa67ed4432ed1e76f5))
- **deps:** update dependency cjs-module-lexer to ^2.3.0 ([#2204](https://github.com/sanity-io/cli/pull/2204)) ([54525db](https://github.com/sanity-io/cli/commit/54525db4d770b0200dd70c7e45158d970063d9eb))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.17.0

## 7.2.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v7.2.0...cli-build-v7.2.1)

_2026-11-17_

### Bug Fixes

- **cli-build:** preserve named array types during serialization ([#2198](https://github.com/sanity-io/cli/pull/2198)) ([04f0fa2](https://github.com/sanity-io/cli/commit/04f0fa2ea878f455be21c0277301076fa5838b71))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.15.1
    - @sanity/workbench-cli bumped to 2.16.1

## 7.2.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v7.1.2...cli-build-v7.2.0)

_2026-11-13_

### Features

- **build:** add `unstable_documentComponent` option to opt out of `_document` components ([#2180](https://github.com/sanity-io/cli/pull/2180)) ([721f9e3](https://github.com/sanity-io/cli/commit/721f9e34e5794a4029087515bdeb53a33407af5b))

### Bug Fixes

- **deps:** update vite and oxc dependencies ([#2160](https://github.com/sanity-io/cli/pull/2160)) ([b624cab](https://github.com/sanity-io/cli/commit/b624cab924f7e17d34eea2fbff6d50553a1f4521))
- **deps:** update dependency picomatch to ^4.0.7 ([#2153](https://github.com/sanity-io/cli/pull/2153)) ([92c3a7f](https://github.com/sanity-io/cli/commit/92c3a7ff49402264b13e707a2a4806d459e12fb6))
- **manifest:** include preview.select in the deployed schema manifest ([#2181](https://github.com/sanity-io/cli/pull/2181)) ([db5dfa5](https://github.com/sanity-io/cli/commit/db5dfa5aeda016b388440b27a6228291093fb788))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.15.0
    - @sanity/workbench-cli bumped to 2.16.0

## 7.1.2

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v7.1.1...cli-build-v7.1.2)

_2026-11-10_

### Bug Fixes

- **build:** remove auth secrets from the url hash before the studio loads ([#1966](https://github.com/sanity-io/cli/pull/1966)) ([9b13061](https://github.com/sanity-io/cli/commit/9b13061b4e3f582d2c28ed77d006d5473c369a14))
- **deps:** update dependency dompurify to ^3.4.17 ([#2140](https://github.com/sanity-io/cli/pull/2140)) ([b782511](https://github.com/sanity-io/cli/commit/b7825113ce41aa50f05a3d4f3e15b8ddd59ac918))
- clean up duplicate code in build logic ([#2148](https://github.com/sanity-io/cli/pull/2148)) ([37f8874](https://github.com/sanity-io/cli/commit/37f88746db79178f1906d3e146e85e885dfa9a6d))
- **cli-build:** warn instead of failing when module server version check is unavailable ([#2096](https://github.com/sanity-io/cli/pull/2096)) ([adee5fe](https://github.com/sanity-io/cli/commit/adee5feb5f51ed30c5c46926fd26969758ac5e42))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.14.2
    - @sanity/workbench-cli bumped to 2.15.2

## 7.1.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v7.1.0...cli-build-v7.1.1)

_2026-11-06_

### Bug Fixes

- **workbench-cli:** reject non-svg app icons ([#2109](https://github.com/sanity-io/cli/pull/2109)) ([6bdfe02](https://github.com/sanity-io/cli/commit/6bdfe0235b87c30ec89cb21dfdcedc1b59f97680))
- **deps:** update sanity-tooling ([#2112](https://github.com/sanity-io/cli/pull/2112)) ([662cbb9](https://github.com/sanity-io/cli/commit/662cbb9ed64f9d5bea739c60d911e1522d1c8afb))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.15.1

## 7.1.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v7.0.3...cli-build-v7.1.0)

_2026-10-30_

### Features

- **cli:** auto-update standalone workbench apps ([#2040](https://github.com/sanity-io/cli/pull/2040)) ([0e8db45](https://github.com/sanity-io/cli/commit/0e8db4512a40c975173404b042d43e226467f356))
- **cli:** auto-update apps inside Workbench ([#2041](https://github.com/sanity-io/cli/pull/2041)) ([8b0d1e7](https://github.com/sanity-io/cli/commit/8b0d1e7aced1a4edcf5e003f76e69bb2e7c912d1))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.15.0
    - @sanity/cli-core bumped to 3.14.1

## 7.0.3

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v7.0.2...cli-build-v7.0.3)

_2026-10-27_

### Bug Fixes

- **schema:** honor absolute `--path` in `schemas extract` ([#2034](https://github.com/sanity-io/cli/pull/2034)) ([5ffe2fc](https://github.com/sanity-io/cli/commit/5ffe2fcf186939cd1dd42748c101cbd47ace4184))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.14.0
    - @sanity/workbench-cli bumped to 2.14.1

## 7.0.2

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v7.0.1...cli-build-v7.0.2)

_2026-10-23_

### Bug Fixes

- **build:** keep default generateBundle order and skip ?url css links ([#2057](https://github.com/sanity-io/cli/pull/2057)) ([1a0408d](https://github.com/sanity-io/cli/commit/1a0408d06c1f5fb256ccc6a5817a680320e6eda6))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.12.0
    - @sanity/workbench-cli bumped to 2.14.0

## 7.0.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v7.0.0...cli-build-v7.0.1)

_2026-10-23_

### Bug Fixes

- **build:** config-only builds verify sanity, not @sanity/sdk-react ([#2053](https://github.com/sanity-io/cli/pull/2053)) ([03a9b7a](https://github.com/sanity-io/cli/commit/03a9b7afd421acf844e772ee7401205d09495953))
- **build:** link stylesheets when cssCodeSplit is false ([#2045](https://github.com/sanity-io/cli/pull/2045)) ([816726a](https://github.com/sanity-io/cli/commit/816726a207564cfde3e1aab6e35c58bb7793ebb8))

## 7.0.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v6.5.0...cli-build-v7.0.0)

_2026-10-22_

### ⚠ BREAKING CHANGES

- Change to the schema/manifest build interface to return schemaInputs instead of the full unserializable object. ([#1997](https://github.com/sanity-io/cli/pull/1997)) ([10c9e7b](https://github.com/sanity-io/cli/commit/10c9e7bd7d1844572f8ab8292a0d0832ebbd2e99))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.11.1
    - @sanity/workbench-cli bumped to 2.13.0

## 6.5.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v6.4.5...cli-build-v6.5.0)

_2026-10-21_

### Features

- **build:** return the module federation manifest from buildStudio and buildApp ([#2026](https://github.com/sanity-io/cli/pull/2026)) ([ee487dd](https://github.com/sanity-io/cli/commit/ee487ddb261dbd0d8936d1918a58263fa0a5f712))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.11.0
    - @sanity/workbench-cli bumped to 2.12.0

## 6.4.5

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v6.4.4...cli-build-v6.4.5)

_2026-10-08_

### Bug Fixes

- **deps:** update react monorepo to ^19.3.0 ([#1954](https://github.com/sanity-io/cli/pull/1954)) ([1d8d74f](https://github.com/sanity-io/cli/commit/1d8d74f47fd234a3f6a545e14250b9c815f14b23))
- **deps:** update sanity-tooling ([#1955](https://github.com/sanity-io/cli/pull/1955)) ([9a3cf63](https://github.com/sanity-io/cli/commit/9a3cf631d084ed36a1bdeea1584d6be86d911213))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.8.4

## 6.4.4

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v6.4.3...cli-build-v6.4.4)

_2026-10-05_

### Bug Fixes

- **deps:** update dependency @rolldown/plugin-babel to ^0.2.4 ([#1948](https://github.com/sanity-io/cli/pull/1948)) ([7f01184](https://github.com/sanity-io/cli/commit/7f01184c332f0c52d2543cb51c08504fdcc17470))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.8.3

## 6.4.3

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v6.4.2...cli-build-v6.4.3)

_2026-10-05_

### Bug Fixes

- **cli-build:** skip the error overlay for error events without an error ([#1940](https://github.com/sanity-io/cli/pull/1940)) ([e36d29a](https://github.com/sanity-io/cli/commit/e36d29af52c889933bf472ca8ee94dbb752dda92))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.8.2

## 6.4.2

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v6.4.1...cli-build-v6.4.2)

_2026-09-28_

### Bug Fixes

- The generated studio entry now imports your `sanity.config` before `sanity`, and the app entry imports your app before `react-dom/client`. A side-effect import at the top of that file, such as `import 'react-devtools-cdt-mcp/register'` or any other tool that must install a global hook before React loads, runs before React initializes during `sanity dev`. A production `sanity build` can still evaluate shared dependency chunks before that code, so the same order is not guaranteed in the built bundle. ([#1925](https://github.com/sanity-io/cli/pull/1925)) ([bc61791](https://github.com/sanity-io/cli/commit/bc6179121f478f74b756d75e79b68e027dd06193))

## 6.4.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v6.4.0...cli-build-v6.4.1)

_2026-09-22_

### Bug Fixes

- **workbench-cli:** share compatible dependencies ([#1885](https://github.com/sanity-io/cli/pull/1885)) ([73392e6](https://github.com/sanity-io/cli/commit/73392e660a936f126df836e7fa6c0cf9613f1538))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.6.0

## 6.4.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v6.3.1...cli-build-v6.4.0)

_2026-09-18_

### Features

- media library url ingest ([#1875](https://github.com/sanity-io/cli/pull/1875)) ([ac3a20c](https://github.com/sanity-io/cli/commit/ac3a20cd49b90d0abcdfed0f8dc8d472bbf3e783))

### Bug Fixes

- **deps:** update dependency @sanity/ui to v4 ([#1816](https://github.com/sanity-io/cli/pull/1816)) ([1085c60](https://github.com/sanity-io/cli/commit/1085c60292174964dc883cb0f0fb783246498a2e))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.8.0
    - @sanity/workbench-cli bumped to 2.5.2

## 6.3.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v6.3.0...cli-build-v6.3.1)

_2026-09-10_

### Bug Fixes

- **cli-build:** disable lightningcss light-dark polyfill ([#1868](https://github.com/sanity-io/cli/pull/1868)) ([d81302e](https://github.com/sanity-io/cli/commit/d81302ed9abc5dbaf287250ba6bb400eebff96ce))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.4.3
    - @sanity/cli-core bumped to 3.7.0

## 6.3.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v6.2.0...cli-build-v6.3.0)

_2026-09-03_

### Features

- bake resource bindings into a statically-imported module instead of an index.html script tag ([#1762](https://github.com/sanity-io/cli/pull/1762)) ([6189dda](https://github.com/sanity-io/cli/commit/6189dda8828fde06edd12a66e2cde3b2e739a32a))

  Resource bindings now ride in a dedicated `sanity-resource-bindings.js` module emitted at the bundle root and imported before app code, so both standalone studios and federated apps resolve them the same way. The index.html script-tag placeholder has been removed.

### Bug Fixes

- **cli:** remove dock prefix from view groups ([#1834](https://github.com/sanity-io/cli/pull/1834)) ([1f3adf8](https://github.com/sanity-io/cli/commit/1f3adf82c2a842bfbb2507d4e12b36d54ccf27b6))
- **cli-build:** remove isomorphic-dompurify in favor of inline JSDOM wrapper ([#1830](https://github.com/sanity-io/cli/pull/1830)) ([d1c8007](https://github.com/sanity-io/cli/commit/d1c8007945746ce36ea2847bfd06e51f2cee29f6))
- only emit the resource-bindings module for Blueprints builds ([#1821](https://github.com/sanity-io/cli/pull/1821)) ([e975887](https://github.com/sanity-io/cli/commit/e9758875ee28cfa7b65b676e9aee5e917fdd8eb8))

  The `sanity-resource-bindings.js` module is now gated behind an `isBlueprints` flag (default off), which `@sanity/runtime-cli` sets when it builds a studio or app for a Blueprint. A normal `sanity build`, `dev`, or `preview` no longer emits or imports it.

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.4.0
    - @sanity/cli-core bumped to 3.6.1

## 6.2.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v6.1.0...cli-build-v6.2.0)

_2026-09-01_

### Features

- serve a standalone entry point for all apps and studios ([#1815](https://github.com/sanity-io/cli/pull/1815)) ([ddfcdd1](https://github.com/sanity-io/cli/commit/ddfcdd185635ee189567161e79885cd35126fec8))

### Bug Fixes

- **deps:** update sanity-tooling ([#1801](https://github.com/sanity-io/cli/pull/1801)) ([d315241](https://github.com/sanity-io/cli/commit/d315241affc6405ce03abb99a509a0250f36c8c2))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.3.0
    - @sanity/cli-core bumped to 3.6.0

## 6.1.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v6.0.2...cli-build-v6.1.0)

_2026-09-01_

### Features

- extract build manifest logic from deployment ([#1777](https://github.com/sanity-io/cli/pull/1777)) ([f7bff14](https://github.com/sanity-io/cli/commit/f7bff14097322a59e814996b7d8962d4678ab216))

### Bug Fixes

- **deps:** update dependency isomorphic-dompurify to v3 ([#1794](https://github.com/sanity-io/cli/pull/1794)) ([7dbd9c0](https://github.com/sanity-io/cli/commit/7dbd9c050278d0fe9e2a9b4954896495c4e4b5bf))
- **deps:** update dependency cjs-module-lexer to ^2.2.1 ([#1803](https://github.com/sanity-io/cli/pull/1803)) ([0427131](https://github.com/sanity-io/cli/commit/0427131bfc665633f0137fe79c16d69a74fdd318))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.2.4
    - @sanity/cli-core bumped to 3.5.1

## 6.0.2

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v6.0.1...cli-build-v6.0.2)

_2026-08-27_

### Bug Fixes

- preserve the app id when loading Studio config ([#1768](https://github.com/sanity-io/cli/pull/1768)) ([e31dfd5](https://github.com/sanity-io/cli/commit/e31dfd5f5d3adb4c3008d30f0d34ada37f74604e))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.5.0
    - @sanity/workbench-cli bumped to 2.2.3

## 6.0.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v6.0.0...cli-build-v6.0.1)

_2026-08-27_

### Bug Fixes

- **workbench:** run `sanity dev` for media library configs and render local views ([#1769](https://github.com/sanity-io/cli/pull/1769)) ([9189bd5](https://github.com/sanity-io/cli/commit/9189bd5092dc8591b9c92df4f1822ea68a0eaa47))

  - Route an `unstable_defineMediaLibrary` config through the workbench dev server so the shell starts and renders it
  - Skip core app manifest extraction silently for config-only projects, dropping the misleading "Manifest creation skipped" warning
  - Convert local dev view interfaces from `surface` to the remote's `type` wire shape, matching deployed apps

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.2.2

## 6.0.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v5.3.1...cli-build-v6.0.0)

_2026-08-26_

### ⚠ BREAKING CHANGES

- Move manifest logic into cli-build package to support blueprints deployment ([#1744](https://github.com/sanity-io/cli/pull/1744)) ([0f174c6](https://github.com/sanity-io/cli/commit/0f174c61e7cf84eda9c2de0b01a0e15224a2d5e2))

### Features

- **workbench:** enable type-safe window, panel, and tile declarations ([#1755](https://github.com/sanity-io/cli/pull/1755)) ([36b61b3](https://github.com/sanity-io/cli/commit/36b61b39d1d09010fa68098d2064d3dab51cdbd3))
- **workbench:** stabilize unstable_defineApp ([#1756](https://github.com/sanity-io/cli/pull/1756)) ([69a180e](https://github.com/sanity-io/cli/commit/69a180ec221e5762e56b7afef59ea952e4d3fee3))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.2.0
    - @sanity/cli-core bumped to 3.4.0

## 5.3.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v5.3.0...cli-build-v5.3.1)

_2026-08-24_

### Bug Fixes

- **cli:** remove react-dom dependency by loading from the local Studio project ([#1716](https://github.com/sanity-io/cli/pull/1716)) ([63dda1a](https://github.com/sanity-io/cli/commit/63dda1a687981d4870a5b9e12fa8f12b2bf9c48f))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.3.0
    - @sanity/workbench-cli bumped to 2.1.0

## 5.3.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v5.2.1...cli-build-v5.3.0)

_2026-08-20_

### Features

- React Compiler can now run on oxc, a native Rust port of the compiler. Opt in from `sanity.cli.ts`: ([#1724](https://github.com/sanity-io/cli/pull/1724)) ([95ee806](https://github.com/sanity-io/cli/commit/95ee806b99c84e4cfdef70d9fb052db7da41bdf8))

  ```ts
  export default defineCliConfig({
    reactCompiler: { transform: "oxc" },
  });
  ```

  - One native pass handles React Compiler, TypeScript/JSX, and Fast Refresh — no babel in the pipeline
  - Install `oxc-transform-react` in your project first, the same way the default transform needs `babel-plugin-react-compiler`
  - Experimental. Babel stays the default, and existing `reactCompiler` configs keep working unchanged

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.2.0

## 5.2.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v5.2.0...cli-build-v5.2.1)

_2026-08-18_

### Bug Fixes

- Migrate `@sanity/cli-core/request` to get-it v9 and upgrade `@sanity/client` to v8 ([#1534](https://github.com/sanity-io/cli/pull/1534)) ([9230315](https://github.com/sanity-io/cli/commit/92303158f7737bc21e40d4dc208e5158445cb0cd))
- **cli-build:** mark @sanity/ui v4 as supported ([#1710](https://github.com/sanity-io/cli/pull/1710)) ([619278b](https://github.com/sanity-io/cli/commit/619278b70c94318c328c7917d85de3d87a836409))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.1.0

## 5.2.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-build-v5.1.0...cli-build-v5.2.0)

_2026-08-14_

### Features

- add resource bindings script tag ([#1678](https://github.com/sanity-io/cli/pull/1678)) ([f1b284c](https://github.com/sanity-io/cli/commit/f1b284c1a4d8b09afa5d4c224d25754e946e06ec))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.0.0
    - @sanity/cli-core bumped to 3.0.0

## [5.1.0](https://github.com/sanity-io/cli/compare/cli-build-v5.0.0...cli-build-v5.1.0)

_2026-07-29_

### Features

- support providing sanityEnv to execution context ([#1608](https://github.com/sanity-io/cli/pull/1608)) ([161efb5](https://github.com/sanity-io/cli/commit/161efb54ec091c2c9603b6e6e469deb12fd374a1))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 2.7.0
    - @sanity/workbench-cli bumped to 1.8.0

## [5.0.0](https://github.com/sanity-io/cli/compare/cli-build-v4.1.1...cli-build-v5.0.0)

_2026-07-23_

### ⚠ BREAKING CHANGES

- Move all user interactivity (except for a couple of log outputs) out of cli-build so that we can customize how events are handled in the Runtime CLI. ([#1585](https://github.com/sanity-io/cli/pull/1585)) ([98ae742](https://github.com/sanity-io/cli/commit/98ae742572f6da3e332d059d24216a46914c419c))

## [4.1.1](https://github.com/sanity-io/cli/compare/cli-build-v4.1.0...cli-build-v4.1.1)

_2026-07-20_

### Bug Fixes

- **workbench:** pre-bundle interface deps in the dev server ([#1557](https://github.com/sanity-io/cli/pull/1557)) ([3522ae7](https://github.com/sanity-io/cli/commit/3522ae7cf4bbd475a2a9d84a300b471bc58870cb))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 1.6.0
    - @sanity/cli-core bumped to 2.5.1

## [4.1.0](https://github.com/sanity-io/cli/compare/cli-build-v4.0.0...cli-build-v4.1.0)

_2026-07-15_

### Features

- Allow boolean for reactCompiler config ([#1513](https://github.com/sanity-io/cli/pull/1513)) ([6a292b7](https://github.com/sanity-io/cli/commit/6a292b7dcca05137b7457f8dcd605f68aa76dac2))

### Bug Fixes

- **cli-build:** add bridge toggle and workbench SPA build steps ([#1516](https://github.com/sanity-io/cli/pull/1516)) ([0679b10](https://github.com/sanity-io/cli/commit/0679b10daae86d52138888457734d632fff5b896))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 1.4.0
    - @sanity/cli-core bumped to 2.4.0

## [4.0.0](https://github.com/sanity-io/cli/compare/cli-build-v3.0.0...cli-build-v4.0.0)

_2026-07-13_

### ⚠ BREAKING CHANGES

- move compareDependencyVersions into cli-build ([#1466](https://github.com/sanity-io/cli/pull/1466)) ([f424cba](https://github.com/sanity-io/cli/commit/f424cba7c1c2de601ce1c7e1d062e3a8dba6745b))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 1.3.0
    - @sanity/cli-core bumped to 2.3.0

## [3.0.0](https://github.com/sanity-io/cli/compare/cli-build-v2.0.1...cli-build-v3.0.0)

_2026-07-07_

### ⚠ BREAKING CHANGES

- move internal build logic to cli-build package ([#1412](https://github.com/sanity-io/cli/pull/1412)) ([de6f30c](https://github.com/sanity-io/cli/commit/de6f30c9adcebecb6cdfd0510762ed1ca44d8fd1))

### Features

- **cli-build:** preconnect and modulepreload the CDN `sanity` module for auto-update studios ([#1402](https://github.com/sanity-io/cli/pull/1402)) ([afd62a5](https://github.com/sanity-io/cli/commit/afd62a5fcc2bb7640026a88f88f445a69293ef7b))

  Re-introduces the resource hints reverted in #1400. `preconnect` only warms a socket, so it runs unconditionally and is safe in every engine. `modulepreload` follows the CDN's cross-origin redirect, which triggers a WebKit CORS bug that blanks the studio, so it is gated behind a positive allowlist: it runs only for engines confirmed to handle the redirect (desktop and Android Chromium and Gecko). Any unrecognised or WebKit engine - including all iOS browsers - falls back to the plain import-map load, costing a missed download rather than risking a blank studio.

- **workbench:** stamp the app's bus identity into its bundle ([#1438](https://github.com/sanity-io/cli/pull/1438)) ([9c7b6cb](https://github.com/sanity-io/cli/commit/9c7b6cb8ae5859a378e2af3c70731cc6a8cefc91))

### Bug Fixes

- **workbench:** thread views/services as one `exposes` bundle through the ([#1424](https://github.com/sanity-io/cli/pull/1424)) ([bebd59b](https://github.com/sanity-io/cli/commit/bebd59b0002c52355efa41eea473b1e02b8b930c))
  build/dev plumbing, so adding a declaration family no longer touches every hop

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 1.2.0
    - @sanity/cli-core bumped to 2.2.0

## [2.0.1](https://github.com/sanity-io/cli/compare/cli-build-v2.0.0...cli-build-v2.0.1)

_2026-07-01_

### Bug Fixes

- **deps:** unpin vite and bump to ^8.1.2 ([#1410](https://github.com/sanity-io/cli/pull/1410)) ([3801bd7](https://github.com/sanity-io/cli/commit/3801bd7ebc4aacf7f3e196b4dd73991f8a24d6b7))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 2.1.3
    - @sanity/workbench-cli bumped to 1.1.3

## [2.0.0](https://github.com/sanity-io/cli/compare/cli-build-v1.1.2...cli-build-v2.0.0)

_2026-06-30_

### ⚠ BREAKING CHANGES

- move buildStaticFiles into cli-build, clean up exports ([#1397](https://github.com/sanity-io/cli/pull/1397)) ([def5e11](https://github.com/sanity-io/cli/commit/def5e11efbe0e7859a3e3b014d17b3e6425feb21))

### Bug Fixes

- **deps:** pin vite to 8.1.0 to avoid broken 8.1.1 studio builds ([#1408](https://github.com/sanity-io/cli/pull/1408)) ([596baa7](https://github.com/sanity-io/cli/commit/596baa753d6479f2ca30318ca299aff3a0ad2aa8))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 2.1.2
    - @sanity/workbench-cli bumped to 1.1.2

## [1.1.2](https://github.com/sanity-io/cli/compare/cli-build-v1.1.1...cli-build-v1.1.2)

_2026-06-29_

### Bug Fixes

- **cli-build:** skip redundant initial render in sanity dev watcher ([#1388](https://github.com/sanity-io/cli/pull/1388)) ([adf90ea](https://github.com/sanity-io/cli/commit/adf90ea6691ee6c36849e426de9729533706f47f))
- revert "feat(cli-build): preconnect and modulepreload the CDN sanity module for auto-update studios (#1276)" ([#1400](https://github.com/sanity-io/cli/pull/1400)) ([e29d4bb](https://github.com/sanity-io/cli/commit/e29d4bbd254f47afd976876587f5cd57dce149bc))
- move logic for getting env vars into cli-build package ([#1373](https://github.com/sanity-io/cli/pull/1373)) ([ae0c624](https://github.com/sanity-io/cli/commit/ae0c624454dad4594eee21ff76a92c162272708e))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 1.1.1

## [1.1.1](https://github.com/sanity-io/cli/compare/cli-build-v1.1.0...cli-build-v1.1.1)

_2026-06-23_

### Bug Fixes

- **deps:** remove rolldown overrides now that vite 8.1.0 ships rolldown 1.1.2 ([#1356](https://github.com/sanity-io/cli/pull/1356)) ([d96cf4f](https://github.com/sanity-io/cli/commit/d96cf4f37648f82416b11753b85d9eba1c3e1742))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 2.1.1

## [1.1.0](https://github.com/sanity-io/cli/compare/cli-build-v1.0.5...cli-build-v1.1.0)

_2026-06-22_

### Features

- **cli-build:** preconnect and modulepreload the CDN sanity module for auto-update studios ([#1276](https://github.com/sanity-io/cli/pull/1276)) ([71d4f20](https://github.com/sanity-io/cli/commit/71d4f20e27edc112038a6887284baeeca772cc73))
- add workbench under unstable flags ([#907](https://github.com/sanity-io/cli/pull/907)) ([a2deacf](https://github.com/sanity-io/cli/commit/a2deacf2ed71783bb34927aca9d2b9b41c2f0f3d))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 2.1.0
    - @sanity/workbench-cli bumped to 1.1.0

## [1.0.5](https://github.com/sanity-io/cli/compare/cli-build-v1.0.4...cli-build-v1.0.5)

_2026-06-11_

### Bug Fixes

- **deps:** bump sanity monorepo packages to v6 ([#1258](https://github.com/sanity-io/cli/pull/1258)) ([72bde8f](https://github.com/sanity-io/cli/commit/72bde8f016ee958b8745e5f01d12b4c6149d6df1))

  Updates `@sanity/schema`, `@sanity/types`, `@sanity/codegen`, `@sanity/import`, and `@sanity/migrate` in `@sanity/cli`, and `@sanity/schema` and `@sanity/types` in `@sanity/cli-build`, to versions compatible with Sanity v6.

## [1.0.4](https://github.com/sanity-io/cli/compare/cli-build-v1.0.3...cli-build-v1.0.4)

_2026-06-11_

### Bug Fixes

- **cli-build:** emit vendor chunks in single vite build for auto-updates ([#1223](https://github.com/sanity-io/cli/pull/1223)) ([a59950f](https://github.com/sanity-io/cli/commit/a59950f8213a5f523270b990a0606ad073316d7a))

  Auto-updating studios and apps no longer run `vite.build` twice, roughly halving `sanity build` times. The vendor packages (`react`, `react-dom`, `styled-components`) are emitted as hashed browser-loadable ESM chunks by the same build that bundles the studio/app, and the import map in `index.html` is derived from the build output. The internal `buildVendorDependencies` helper is removed in favor of `resolveVendorBuildConfig` and a consolidated `autoUpdates` build option.

## [1.0.3](https://github.com/sanity-io/cli/compare/cli-build-v1.0.2...cli-build-v1.0.3)

_2026-06-10_

### Bug Fixes

- **deps:** Update react monorepo to ^19.2.7 ([#1245](https://github.com/sanity-io/cli/pull/1245)) ([73677fa](https://github.com/sanity-io/cli/commit/73677fafeabc2633bfb8e683fd36f8ade89022a6))

## [1.0.2](https://github.com/sanity-io/cli/compare/cli-build-v1.0.1...cli-build-v1.0.2)

_2026-06-10_

### Bug Fixes

- remove spread operator from viteReact plugin ([#1230](https://github.com/sanity-io/cli/pull/1230)) ([23e6568](https://github.com/sanity-io/cli/commit/23e6568dbdd319e2e2f77a8275853800233150cc))

## [1.0.1](https://github.com/sanity-io/cli/compare/cli-build-v1.0.0...cli-build-v1.0.1)

_2026-06-04_

### Bug Fixes

- **deps:** update dependency semver to ^7.8.1 ([#1187](https://github.com/sanity-io/cli/pull/1187)) ([d34c1e6](https://github.com/sanity-io/cli/commit/d34c1e62f9696f0bbd9cb7d86e32998ae17c2669))

## [1.0.0](https://github.com/sanity-io/cli/compare/cli-build-v0.2.2...cli-build-v1.0.0)

_2026-06-04_

### ⚠ BREAKING CHANGES

- Upgrade to Vite v8, plugin-react to v6, vite-node to v6 ([#698](https://github.com/sanity-io/cli/pull/698)) ([8d77ae6](https://github.com/sanity-io/cli/commit/8d77ae6981f5b3986d19e928df28891f472baa03))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 2.0.0

## [0.2.2](https://github.com/sanity-io/cli/compare/cli-build-v0.2.1...cli-build-v0.2.2)

_2026-06-03_

### Bug Fixes

- ensure babel-plugin-react-compiler is a peer dependency ([#1175](https://github.com/sanity-io/cli/pull/1175)) ([d2de934](https://github.com/sanity-io/cli/commit/d2de934fa3bfbe3d82ca37ad9db3eae567677a4b))
- **deps:** Update react monorepo to ^19.2.6 ([#1173](https://github.com/sanity-io/cli/pull/1173)) ([c847618](https://github.com/sanity-io/cli/commit/c8476184695ec6331abefd8dfb3f8ad2402d6e55))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 1.3.4

## [0.2.1](https://github.com/sanity-io/cli/compare/cli-build-v0.2.0...cli-build-v0.2.1)

_2026-06-02_

### Bug Fixes

- add missing changeset for `@sanity/cli-core` ([#1153](https://github.com/sanity-io/cli/pull/1153)) ([ef5b390](https://github.com/sanity-io/cli/commit/ef5b390a439ca8612584ce1c3c1f7d4dbab8172f))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 1.3.3

## [0.2.0](https://github.com/sanity-io/cli/compare/cli-build-v0.1.1...cli-build-v0.2.0)

_2026-06-02_

### Features

- Move more build/schema logic to cli-build package ([#1130](https://github.com/sanity-io/cli/pull/1130)) ([6165c80](https://github.com/sanity-io/cli/commit/6165c80c63ab6af0dd76b36e60f1d78f798eb13d))

## [0.1.1](https://github.com/sanity-io/cli/compare/cli-build-v0.1.0...cli-build-v0.1.1)

_2026-05-13_

### Bug Fixes

- release to re-publish new cli-build package ([#1077](https://github.com/sanity-io/cli/pull/1077)) ([2fae51f](https://github.com/sanity-io/cli/commit/2fae51f7c06acdf5b5cb711cfdcfa36749b7ba97))

## [0.1.0](https://github.com/sanity-io/cli/releases/tag/cli-build-v0.1.0)

_2026-05-13_

### Features

- split out build logic into a new package ([#1062](https://github.com/sanity-io/cli/pull/1062)) ([543223d](https://github.com/sanity-io/cli/commit/543223d697f252f020d6668fd39a56db03839148))
