# Changelog

## 3.21.2

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.21.1...cli-core-v3.21.2)

_2026-12-31_

### Bug Fixes

- **cli-core:** disable the filesystem transpile cache ([#2692](https://github.com/sanity-io/cli/pull/2692)) ([178be9d](https://github.com/sanity-io/cli/commit/178be9dceca611666fe8113959567801dfd597ae))

## 3.21.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.21.0...cli-core-v3.21.1)

_2026-12-28_

### Bug Fixes

- **cli:** refuse token routes in the mcp `api` policy ([#2634](https://github.com/sanity-io/cli/pull/2634)) ([6aff6fe](https://github.com/sanity-io/cli/commit/6aff6fe2357f17b7c3cb2a6570b6b23d8c96373e))

## 3.21.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.20.1...cli-core-v3.21.0)

_2026-12-28_

### Features

- **build:** warn about secrets in public environment variables and build output ([#2647](https://github.com/sanity-io/cli/pull/2647)) ([3e1646f](https://github.com/sanity-io/cli/commit/3e1646f06a083af6f1cb8f53bfb0bb1aba4f5b3e))

## 3.20.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.20.0...cli-core-v3.20.1)

_2026-12-22_

### Bug Fixes

- **cli-core:** time out waiting for the studio worker binding channel ([#2661](https://github.com/sanity-io/cli/pull/2661)) ([7aa9a5a](https://github.com/sanity-io/cli/commit/7aa9a5a48167df7d8113a85f59f14723895f260a))

## 3.20.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.19.1...cli-core-v3.20.0)

_2026-12-22_

### Features

- `sanity dev`, `sanity build` and `sanity preview` now resolve `@sanity/blueprints/discovery` lookups from the deployed Stack for a studio that its blueprint declares with `defineStudio`. Such a studio no longer needs a `sanity.cli.ts`. ([#2575](https://github.com/sanity-io/cli/pull/2575)) ([cb5cd71](https://github.com/sanity-io/cli/commit/cb5cd7165136d974481ee1acf38d38c9e789c01e))

### Bug Fixes

- **cli:** resolve bindings for manifests in declared studios ([#2651](https://github.com/sanity-io/cli/pull/2651)) ([2e1755e](https://github.com/sanity-io/cli/commit/2e1755e08d466d3a4995948cd646e29cc6c2181b))
- **cli-core:** resolve the nearest project root so nested apps aren't built as an ancestor Studio ([#2568](https://github.com/sanity-io/cli/pull/2568)) ([ee64c6b](https://github.com/sanity-io/cli/commit/ee64c6b884e7c679e4ffe3bd5229d340848f29e0))
- **cli:** resolve nested projects consistently across commands ([#2570](https://github.com/sanity-io/cli/pull/2570)) ([8c8f853](https://github.com/sanity-io/cli/commit/8c8f853098d4180dc6931f099a094882f496c8b9))
- **cli:** harden studio blueprint binding commands ([#2658](https://github.com/sanity-io/cli/pull/2658)) ([a358321](https://github.com/sanity-io/cli/commit/a358321f52ead3055b4eb69460cf80f4c507d80e))
- **cli:** use studio project defaults when cli config is missing ([#2652](https://github.com/sanity-io/cli/pull/2652)) ([1684b91](https://github.com/sanity-io/cli/commit/1684b914234af854fa4b13bdd183451c219e2805))

## 3.19.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.19.0...cli-core-v3.19.1)

_2026-12-15_

### Bug Fixes

- **deps:** update dependency @inquirer/core to ^12.1.2 ([#2562](https://github.com/sanity-io/cli/pull/2562)) ([2f2dea4](https://github.com/sanity-io/cli/commit/2f2dea40c3400c5dddcc1a16e39965c386391347))
- **deps:** update dependency @inquirer/prompts to ^8.8.2 ([#2563](https://github.com/sanity-io/cli/pull/2563)) ([2cd2df9](https://github.com/sanity-io/cli/commit/2cd2df97df010040adefa364f236415773c08bad))

## 3.19.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.18.0...cli-core-v3.19.0)

_2026-12-04_

### Features

- Keep the project access token out of `sanity new` output. ([#2380](https://github.com/sanity-io/cli/pull/2380)) ([68474cd](https://github.com/sanity-io/cli/commit/68474cd75ec461018a6d0ff6901f917b28abb0db))

### Bug Fixes

- **graphql:** deprecate the source option for GraphQL APIs ([#2391](https://github.com/sanity-io/cli/pull/2391)) ([7b3e2f3](https://github.com/sanity-io/cli/commit/7b3e2f35be08351b5c54c1c2ec36375fcec99b66))
- read studio workspaces directly instead of their sources ([#2390](https://github.com/sanity-io/cli/pull/2390)) ([2fc7b2b](https://github.com/sanity-io/cli/commit/2fc7b2b34ea7eeb5f323f50e64a64e705a7b584b))

## 3.18.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.17.0...cli-core-v3.18.0)

_2026-11-30_

### Features

- **workbench-cli:** show app details on undeploy ([#2316](https://github.com/sanity-io/cli/pull/2316)) ([60bf9ee](https://github.com/sanity-io/cli/commit/60bf9ee90a5c693b8a30a968ef4985a6e709438c))

## 3.17.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.16.0...cli-core-v3.17.0)

_2026-11-27_

### Features

- **cli:** deploy and undeploy dashboard configurations ([#2263](https://github.com/sanity-io/cli/pull/2263)) ([23207ff](https://github.com/sanity-io/cli/commit/23207ff32fd6277ebad5f13706439dc64d245c4b))
- **cli:** summarize media library config deploys like apps ([#2284](https://github.com/sanity-io/cli/pull/2284)) ([563974b](https://github.com/sanity-io/cli/commit/563974bc42a7ed19c7751c99812a501b2e2ed6b6))
- **cli-core:** load studio schema and manifest helpers through sanity/cli getStudioCliTooling ([#2313](https://github.com/sanity-io/cli/pull/2313)) ([613ec7b](https://github.com/sanity-io/cli/commit/613ec7b3b8e705ab2ab01b6f4b7166248bb205f3))

### Bug Fixes

- **deps:** update dependency @inquirer/core to ^12.1.1 ([#2308](https://github.com/sanity-io/cli/pull/2308)) ([35ccc7c](https://github.com/sanity-io/cli/commit/35ccc7cb486dacf601a0c87de68e7c064580d5f2))

## 3.16.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.15.1...cli-core-v3.16.0)

_2026-11-20_

### Features

- **cli-core:** add readImageFile for image uploads ([#2251](https://github.com/sanity-io/cli/pull/2251)) ([4cd18e4](https://github.com/sanity-io/cli/commit/4cd18e4e10c050379f110ad5d779744a3ccc05cb))

## 3.15.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.15.0...cli-core-v3.15.1)

_2026-11-17_

### Bug Fixes

- **cli-core:** make the CLI config file readable by its owner only ([#2183](https://github.com/sanity-io/cli/pull/2183)) ([687c6e4](https://github.com/sanity-io/cli/commit/687c6e4d3c66df1224926cc5bd7ec8d8f20eb6ef))

  Since 6.0.0, the file that stores your CLI login (`~/.config/sanity/config.json`) could be created readable by other users on the same computer. The CLI now creates it readable only by you, and fixes an existing file the next time you run a command. If you use the CLI on a computer shared with other people, you can replace your login token by running `sanity logout` and then `sanity login`.

## 3.15.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.14.2...cli-core-v3.15.0)

_2026-11-13_

### Features

- **build:** add `unstable_documentComponent` option to opt out of `_document` components ([#2180](https://github.com/sanity-io/cli/pull/2180)) ([721f9e3](https://github.com/sanity-io/cli/commit/721f9e34e5794a4029087515bdeb53a33407af5b))

### Bug Fixes

- **deps:** update vite and oxc dependencies ([#2160](https://github.com/sanity-io/cli/pull/2160)) ([b624cab](https://github.com/sanity-io/cli/commit/b624cab924f7e17d34eea2fbff6d50553a1f4521))
- **deps:** update dependency @inquirer/core to ^12.0.6 ([#2163](https://github.com/sanity-io/cli/pull/2163)) ([d8e7e11](https://github.com/sanity-io/cli/commit/d8e7e11b36be836a202455d8ff286b53e1686ed1))
- **deps:** update dependency @inquirer/prompts to ^8.7.5 ([#2164](https://github.com/sanity-io/cli/pull/2164)) ([97e01cd](https://github.com/sanity-io/cli/commit/97e01cdb4b318131fa2a3bf417aa1c1eeb58a297))

## 3.14.2

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.14.1...cli-core-v3.14.2)

_2026-11-10_

### Bug Fixes

- **deps:** require `@sanity/client` 8.15 or later, which the generated `sanity context` commands need ([#2144](https://github.com/sanity-io/cli/pull/2144)) ([35ea6e0](https://github.com/sanity-io/cli/commit/35ea6e0fae0e66a2bf6c7c1bc10875c56989bab4))

## 3.14.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.14.0...cli-core-v3.14.1)

_2026-10-30_

### Bug Fixes

- **cli-core:** support package resolution with yarn pnp ([#2083](https://github.com/sanity-io/cli/pull/2083)) ([315b70e](https://github.com/sanity-io/cli/commit/315b70ee9fe5ef8bfe47cbdef091734c931b3c40))

## 3.14.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.13.0...cli-core-v3.14.0)

_2026-10-27_

### Features

- allow sanity internal env to be used for a local override ([#2071](https://github.com/sanity-io/cli/pull/2071)) ([ba0ff29](https://github.com/sanity-io/cli/commit/ba0ff292d273a659db06eb0906da1db8d1ba1afb))

### Bug Fixes

- standardize on --project over --project-id ([#2073](https://github.com/sanity-io/cli/pull/2073)) ([f2bdd54](https://github.com/sanity-io/cli/commit/f2bdd549a01ba954ad4fabd5323924017a756362))

## 3.13.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.12.0...cli-core-v3.13.0)

_2026-10-26_

### Features

- **init:** search organizations, projects and datasets ([#1984](https://github.com/sanity-io/cli/pull/1984)) ([1debe1d](https://github.com/sanity-io/cli/commit/1debe1de70ae57fe4e482d0c7888e8618a9d2eb4))

## 3.12.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.11.1...cli-core-v3.12.0)

_2026-10-23_

### Features

- **deploy:** sync media-library aspect documents on config deploy (DAM-1821) ([#2018](https://github.com/sanity-io/cli/pull/2018)) ([fda50ee](https://github.com/sanity-io/cli/commit/fda50eebce218ccfccac0bbd9871a1d71327f367))

## 3.11.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.11.0...cli-core-v3.11.1)

_2026-10-22_

### Bug Fixes

- **cli-core:** preserve source map comments inside dependency strings ([#1973](https://github.com/sanity-io/cli/pull/1973)) ([05902fc](https://github.com/sanity-io/cli/commit/05902fc50e2f90bed0f230d8a180607573257456))

## 3.11.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.10.0...cli-core-v3.11.0)

_2026-10-21_

### Features

- **cli:** standardize json output and errors ([#1994](https://github.com/sanity-io/cli/pull/1994)) ([69ef7f7](https://github.com/sanity-io/cli/commit/69ef7f7a9713f0dc85fb15627a341732d833b848))

## 3.10.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.9.2...cli-core-v3.10.0)

_2026-10-17_

### Features

- **tokens:** create organization tokens with org permissions and project roles ([#1989](https://github.com/sanity-io/cli/pull/1989)) ([9f33a2f](https://github.com/sanity-io/cli/commit/9f33a2f1f4308e3c31c2cf1cd4db9544cd3d65c3))

## 3.9.2

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.9.1...cli-core-v3.9.2)

_2026-10-15_

### Bug Fixes

- `sanity deploy` no longer uploads an empty schema when `sanity.config` also exports `projectId` and `dataset` by name. The default export is now read first, like in v3. ([#1980](https://github.com/sanity-io/cli/pull/1980)) ([993a875](https://github.com/sanity-io/cli/commit/993a875214162529d9ba0a0ffb9ca6dcc4690941))

## 3.9.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.9.0...cli-core-v3.9.1)

_2026-10-14_

### Bug Fixes

- **cli-core:** skip dependency source maps in the studio worker ([#1967](https://github.com/sanity-io/cli/pull/1967)) ([a31f941](https://github.com/sanity-io/cli/commit/a31f94133517fa18216712ce4d39f2324d1a6092))

## 3.9.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.8.2...cli-core-v3.9.0)

_2026-10-08_

### Features

- **typegen:** generate types per dataset with typegen.resources (beta) ([#1952](https://github.com/sanity-io/cli/pull/1952)) ([68a314c](https://github.com/sanity-io/cli/commit/68a314c10669e5e606fa19202753320a8e6c27f1))

## 3.8.2

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.8.1...cli-core-v3.8.2)

_2026-10-02_

### Bug Fixes

- **cli:** speed up startup by deferring heavy imports ([#1929](https://github.com/sanity-io/cli/pull/1929)) ([2d8c511](https://github.com/sanity-io/cli/commit/2d8c511936532b2cd9dfe9700afaa8a424785136))

## 3.8.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.8.0...cli-core-v3.8.1)

_2026-09-24_

### Bug Fixes

- **cli-core:** restore CommonJS interop for studio dependency graphs, so minified UMD modules, `exports.default = obj` modules, and modules ending in the `module.exports.default = module.exports` interop footer (which every `@babel/runtime` helper uses) import correctly again ([#1864](https://github.com/sanity-io/cli/pull/1864)) ([3f16e1b](https://github.com/sanity-io/cli/commit/3f16e1b1e34d8925edbe16d4b478a76f3e234566))

## 3.8.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.7.0...cli-core-v3.8.0)

_2026-09-18_

### Features

- let plugins declare which of their commands are safe for programmatic invocation ([#1825](https://github.com/sanity-io/cli/pull/1825)) ([6b7de5d](https://github.com/sanity-io/cli/commit/6b7de5d44104c4a7d3a631db803f672fc1e959a7))

  Commands contributed by oclif plugins were unreachable from programmatic callers such as the MCP server, because the policy table only covered `@sanity/cli`'s own commands and only `SanityCommand` subclasses can run inside the CLI execution context. A plugin can now declare policies for the commands it contributes by pointing at a policy module from its package.json:

  ```json
  { "sanity": { "invocationPolicies": "./dist/invocationPolicies.js" } }
  ```

  The module exports an `invocationPolicies` table built from the new `@sanity/cli-core/commandPolicy` contract. Declaring a policy is a request, not a grant: entries for commands the plugin does not contribute are ignored, a plugin cannot take over a command the CLI already governs, and a command that does not extend `SanityCommand` is refused regardless of its policy. Plugins that declare nothing stay denied, so this changes no existing behaviour.

### Bug Fixes

- **deploy:** support explicit unattended app creation ([#1901](https://github.com/sanity-io/cli/pull/1901)) ([95e8624](https://github.com/sanity-io/cli/commit/95e8624e443aefc6cbeacbb11b12421b9ab803fd))

## 3.7.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.6.1...cli-core-v3.7.0)

_2026-09-10_

### Features

- **cli-core:** accept numbers and Dates in `formatDateTime`, add `formatElapsed` for precise durations ([#1848](https://github.com/sanity-io/cli/pull/1848)) ([48fa623](https://github.com/sanity-io/cli/commit/48fa623dd56cf82bdb4bb3d5c76161face016715))

## 3.6.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.6.0...cli-core-v3.6.1)

_2026-09-03_

### Bug Fixes

- **cli:** remove dock prefix from view groups ([#1834](https://github.com/sanity-io/cli/pull/1834)) ([1f3adf8](https://github.com/sanity-io/cli/commit/1f3adf82c2a842bfbb2507d4e12b36d54ccf27b6))
- **cli-core:** use Jiti for CLI config loading instead of tsx ([#1793](https://github.com/sanity-io/cli/pull/1793)) ([5664c73](https://github.com/sanity-io/cli/commit/5664c731f95acf6ea65c13aeea2676a1fca51c22))

## 3.6.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.5.1...cli-core-v3.6.0)

_2026-09-01_

### Features

- **cli-core:** export date and time parse/format utilities ([#1790](https://github.com/sanity-io/cli/pull/1790)) ([0f93a40](https://github.com/sanity-io/cli/commit/0f93a4085a5a17f33be6713a7a665d67ec75cf5e))

## 3.5.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.5.0...cli-core-v3.5.1)

_2026-09-01_

### Bug Fixes

- **cli-core:** disable ora stdin discarding so ctrl+c interrupts spinners ([#1784](https://github.com/sanity-io/cli/pull/1784)) ([56726e1](https://github.com/sanity-io/cli/commit/56726e1567077424b00043b88e7c50c51a510b57))

## 3.5.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.4.0...cli-core-v3.5.0)

_2026-08-27_

### Features

- **cli-core:** support flags that are required in unattended mode and display them as required in unattended help ([#1765](https://github.com/sanity-io/cli/pull/1765)) ([1e839a9](https://github.com/sanity-io/cli/commit/1e839a9d2974f0fa013de4cf7f7fb4220166a1cc))

### Bug Fixes

- preserve the app id when loading Studio config ([#1768](https://github.com/sanity-io/cli/pull/1768)) ([e31dfd5](https://github.com/sanity-io/cli/commit/e31dfd5f5d3adb4c3008d30f0d34ada37f74604e))

## 3.4.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.3.0...cli-core-v3.4.0)

_2026-08-26_

### Features

- **workbench:** enable type-safe window, panel, and tile declarations ([#1755](https://github.com/sanity-io/cli/pull/1755)) ([36b61b3](https://github.com/sanity-io/cli/commit/36b61b39d1d09010fa68098d2064d3dab51cdbd3))
- **workbench:** stabilize unstable_defineApp ([#1756](https://github.com/sanity-io/cli/pull/1756)) ([69a180e](https://github.com/sanity-io/cli/commit/69a180ec221e5762e56b7afef59ea952e4d3fee3))

### Bug Fixes

- reduce dependency on lodash-es ([#1750](https://github.com/sanity-io/cli/pull/1750)) ([4a2dcce](https://github.com/sanity-io/cli/commit/4a2dcce5bbdbe42011cb6abf8b84a3c9cf030ea9))

## 3.3.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.2.0...cli-core-v3.3.0)

_2026-08-24_

### Features

- include source of auth token in `sanity debug` ([#1690](https://github.com/sanity-io/cli/pull/1690)) ([e64da59](https://github.com/sanity-io/cli/commit/e64da593359c6b8de6d62a07a0a7a07f77a11d3a))

### Bug Fixes

- **cli-core:** keep reactCompiler typed when a compiler package is not installed ([#1735](https://github.com/sanity-io/cli/pull/1735)) ([828009e](https://github.com/sanity-io/cli/commit/828009e18b4dac6540290c3259a820c5e22cb4ca))

## 3.2.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.1.0...cli-core-v3.2.0)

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

## 3.1.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v3.0.0...cli-core-v3.1.0)

_2026-08-18_

### Features

- Migrate `@sanity/cli-core/request` to get-it v9 and upgrade `@sanity/client` to v8 ([#1534](https://github.com/sanity-io/cli/pull/1534)) ([9230315](https://github.com/sanity-io/cli/commit/92303158f7737bc21e40d4dc208e5158445cb0cd))

## 3.0.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v2.8.1...cli-core-v3.0.0)

_2026-08-14_

### ⚠ BREAKING CHANGES

- **cli:** unify the --json shape of deploy and undeploy ([#1691](https://github.com/sanity-io/cli/pull/1691)) ([8ed25bb](https://github.com/sanity-io/cli/commit/8ed25bbc0c2e2b3365d5b3dcd88567563ae9ab5a))

### Bug Fixes

- **cli:** trim deploy payload and undeploy dry-run output ([#1696](https://github.com/sanity-io/cli/pull/1696)) ([1462d82](https://github.com/sanity-io/cli/commit/1462d8236f67a706397ca774fb3f9abaf4929cd6))
- adopt typegen CLI integration ([#1634](https://github.com/sanity-io/cli/pull/1634)) ([45406ea](https://github.com/sanity-io/cli/commit/45406ea76e40cd63f70b658d656ef75a4059a889))

## 2.8.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-core-v2.8.0...cli-core-v2.8.1)

_2026-08-04_

### Bug Fixes

- ensure programmatic CLI calls don't use host lineage or debug configuration ([#1658](https://github.com/sanity-io/cli/pull/1658)) ([858a487](https://github.com/sanity-io/cli/commit/858a487e53b4f475c829e52267770f571d311cfa))

  Fixes a bug where programmatic CLI use would inherit the host's [Sanity lineage](https://www.sanity.io/docs/functions/functions-cheatsheet#k7a3b783ece7d) and `DEBUG` configuration

## [2.8.0](https://github.com/sanity-io/cli/compare/cli-core-v2.7.1...cli-core-v2.8.0)

_2026-08-03_

### Features

- **cli:** add sanity new, sanity projects unclaimed ([#1622](https://github.com/sanity-io/cli/pull/1622)) ([558b79b](https://github.com/sanity-io/cli/commit/558b79bb5218e7ba6e3b970c2140121ed99e262e))

### Bug Fixes

- **config:** stop workbench types from leaking into app config ([#1632](https://github.com/sanity-io/cli/pull/1632)) ([b63bae4](https://github.com/sanity-io/cli/commit/b63bae404e8fc98cb3eefba1e0b978f7b3ae5975))

## [2.7.1](https://github.com/sanity-io/cli/compare/cli-core-v2.7.0...cli-core-v2.7.1)

_2026-07-29_

### Bug Fixes

- Stricter context for cli invoke ([#1618](https://github.com/sanity-io/cli/pull/1618)) ([f857468](https://github.com/sanity-io/cli/commit/f85746877a7913bbab5c7cf43c4d6dbacd09504e))

## [2.7.0](https://github.com/sanity-io/cli/compare/cli-core-v2.6.0...cli-core-v2.7.0)

_2026-07-29_

### Features

- support providing sanityEnv to execution context ([#1608](https://github.com/sanity-io/cli/pull/1608)) ([161efb5](https://github.com/sanity-io/cli/commit/161efb54ec091c2c9603b6e6e469deb12fd374a1))

## [2.6.0](https://github.com/sanity-io/cli/compare/cli-core-v2.5.1...cli-core-v2.6.0)

_2026-07-28_

### Features

- Invoke allowed commands from outside the cli ([#1598](https://github.com/sanity-io/cli/pull/1598)) ([93f54ec](https://github.com/sanity-io/cli/commit/93f54ecafb5fb039633b6d60024c96b9d733573c))

### Bug Fixes

- **cli:** stop printing "null" as the user when authenticating with a token ([#1604](https://github.com/sanity-io/cli/pull/1604)) ([513a5ab](https://github.com/sanity-io/cli/commit/513a5ab18f50f64b663a901de0dab5f0dc9deb10))

## [2.5.1](https://github.com/sanity-io/cli/compare/cli-core-v2.5.0...cli-core-v2.5.1)

_2026-07-20_

### Bug Fixes

- link to project members page when projectUserNotFoundError is thrown ([#1567](https://github.com/sanity-io/cli/pull/1567)) ([9a4b509](https://github.com/sanity-io/cli/commit/9a4b50985a0671a42cf9e6c43ef8df9c083d8a02))

  `projectUserNotFoundError` errors now include a link to the project members page, where you can update access to the project to resolve the error.

## [2.5.0](https://github.com/sanity-io/cli/compare/cli-core-v2.4.0...cli-core-v2.5.0)

_2026-07-17_

### Features

- declare application visibility from the CLI config ([#1541](https://github.com/sanity-io/cli/pull/1541)) ([cc06484](https://github.com/sanity-io/cli/commit/cc06484481b6586c40320836b311ea1395119c47))

### Bug Fixes

- **cli-core:** prevent silent SIGABRT (exit 134) in `sanity schemas deploy` and other one-shot studio worker commands ([#1554](https://github.com/sanity-io/cli/pull/1554)) ([9baab95](https://github.com/sanity-io/cli/commit/9baab9594e17ffa7a64a61871d09dbfcaf95b36e))

  With Vite 8, studio bundling runs through rolldown — a native addon with its own thread pool. The studio worker never closed its Vite server, and the main thread called `worker.terminate()` as soon as the worker posted its result, destroying the worker's event loop while rolldown's threads were still live. The next threadsafe-function call then aborted the whole process with no output (reliably on macOS, intermittently on Linux), affecting `schemas deploy`/`extract`/`validate`/`list`/`delete`, `graphql deploy`, `manifest extract`, and `deploy`.

  One-shot studio workers now close their Vite server (bounded by a timeout) before posting any message to the main thread, and the main thread never force-terminates them — settled workers are unref'd and tear down with the process. Errors thrown while loading the studio config (e.g. a broken `sanity.config.ts`) are serialized and posted after cleanup, so the real error surfaces instead of exit 134.

- **workbench:** forward app slug to the dev workbench ([#1537](https://github.com/sanity-io/cli/pull/1537)) ([a2e001c](https://github.com/sanity-io/cli/commit/a2e001c07cefdce2a2c51556a362f966a64c8073))

## [2.4.0](https://github.com/sanity-io/cli/compare/cli-core-v2.3.0...cli-core-v2.4.0)

_2026-07-15_

### Features

- **workbench:** undeploy through the applications API ([#1472](https://github.com/sanity-io/cli/pull/1472)) ([6ddf505](https://github.com/sanity-io/cli/commit/6ddf505229ebc19169572d225385d9ed6f22f4cb))
- Allow boolean for reactCompiler config ([#1513](https://github.com/sanity-io/cli/pull/1513)) ([6a292b7](https://github.com/sanity-io/cli/commit/6a292b7dcca05137b7457f8dcd605f68aa76dac2))

## [2.3.0](https://github.com/sanity-io/cli/compare/cli-core-v2.2.1...cli-core-v2.3.0)

_2026-07-13_

### Features

- **undeploy:** add --dry-run flag ([#1470](https://github.com/sanity-io/cli/pull/1470)) ([f381c73](https://github.com/sanity-io/cli/commit/f381c73b29827f2f0c420a3dd9e9f53b082b4e8b))

## [2.2.1](https://github.com/sanity-io/cli/compare/cli-core-v2.2.0...cli-core-v2.2.1)

_2026-07-07_

### Bug Fixes

- **types:** export ConfigStore in both /config and /types cli-core export sub-paths ([#1447](https://github.com/sanity-io/cli/pull/1447)) ([eb54522](https://github.com/sanity-io/cli/commit/eb5452239dbf51c7a41f92e99359ca4843a8aa7d))

## [2.2.0](https://github.com/sanity-io/cli/compare/cli-core-v2.1.3...cli-core-v2.2.0)

_2026-07-07_

### Features

- **cli:** treat `--json` as unattended mode, so a command emitting machine-readable output never stops at a prompt a caller can't answer ([#1420](https://github.com/sanity-io/cli/pull/1420)) ([05f768b](https://github.com/sanity-io/cli/commit/05f768b998d6848f12c7bbeedb6b1fa5d0928486))
- **workbench:** move the typed `isWorkbenchApp` to `@sanity/workbench-cli`, derived from the schema so it can't drift. `@sanity/cli-core` keeps a boolean `isWorkbenchApp` for compatibility. ([#1429](https://github.com/sanity-io/cli/pull/1429)) ([263bbf9](https://github.com/sanity-io/cli/commit/263bbf917da5de55c65f4b4a7d3215d87ed87b49))
- **cli:** add `unstable_bundledDev` opt-in for Vite's experimental bundled dev mode ([#1413](https://github.com/sanity-io/cli/pull/1413)) ([37d1831](https://github.com/sanity-io/cli/commit/37d1831f8062535fbdf558f726f4f273822647fc))

  Set `unstable_bundledDev: true` in `sanity.cli.ts` to make `sanity dev` serve a bundled module graph (Vite's `experimental.bundledDev`) instead of individual ES modules. This can significantly speed up dev-server startup and full page reloads for large studios, while HMR stays instant. The regular unbundled dev server remains the default and is unchanged when the option is absent.

  Requires `vite@^8.1.3` — earlier 8.1.x releases ship a Rolldown codegen bug that crashes the bundled studio on startup. The option is unstable and may change or be removed while the underlying Vite feature is experimental.

- **refactor:** granular cli-core exports ([#1439](https://github.com/sanity-io/cli/pull/1439)) ([da98c2c](https://github.com/sanity-io/cli/commit/da98c2c2e0c807df0c1adb51723835f8403d9f35))

### Bug Fixes

- **workbench:** add `unstable_defineMediaLibrary` ([#1423](https://github.com/sanity-io/cli/pull/1423)) ([2c7c00c](https://github.com/sanity-io/cli/commit/2c7c00c5f1d0136b95b085db840764a07612f345))

  Declare the Sanity Media Library as a workbench app and define its installation config.

## [2.1.3](https://github.com/sanity-io/cli/compare/cli-core-v2.1.2...cli-core-v2.1.3)

_2026-07-01_

### Bug Fixes

- **deps:** unpin vite and bump to ^8.1.2 ([#1410](https://github.com/sanity-io/cli/pull/1410)) ([3801bd7](https://github.com/sanity-io/cli/commit/3801bd7ebc4aacf7f3e196b4dd73991f8a24d6b7))

## [2.1.2](https://github.com/sanity-io/cli/compare/cli-core-v2.1.1...cli-core-v2.1.2)

_2026-06-30_

### Bug Fixes

- **deps:** pin vite to 8.1.0 to avoid broken 8.1.1 studio builds ([#1408](https://github.com/sanity-io/cli/pull/1408)) ([596baa7](https://github.com/sanity-io/cli/commit/596baa753d6479f2ca30318ca299aff3a0ad2aa8))

## [2.1.1](https://github.com/sanity-io/cli/compare/cli-core-v2.1.0...cli-core-v2.1.1)

_2026-06-23_

### Bug Fixes

- **deps:** remove rolldown overrides now that vite 8.1.0 ships rolldown 1.1.2 ([#1356](https://github.com/sanity-io/cli/pull/1356)) ([d96cf4f](https://github.com/sanity-io/cli/commit/d96cf4f37648f82416b11753b85d9eba1c3e1742))

## [2.1.0](https://github.com/sanity-io/cli/compare/cli-core-v2.0.1...cli-core-v2.1.0)

_2026-06-22_

### Features

- add workbench under unstable flags ([#907](https://github.com/sanity-io/cli/pull/907)) ([a2deacf](https://github.com/sanity-io/cli/commit/a2deacf2ed71783bb34927aca9d2b9b41c2f0f3d))

## [2.0.1](https://github.com/sanity-io/cli/compare/cli-core-v2.0.0...cli-core-v2.0.1)

_2026-06-04_

### Bug Fixes

- **deps:** update dependency @inquirer/prompts to ^8.5.2 ([#1193](https://github.com/sanity-io/cli/pull/1193)) ([4110e29](https://github.com/sanity-io/cli/commit/4110e296dde37a5a9fda6a0eb8576e9d780d1546))

## [2.0.0](https://github.com/sanity-io/cli/compare/cli-core-v1.3.4...cli-core-v2.0.0)

_2026-06-04_

### ⚠ BREAKING CHANGES

- Upgrade to Vite v8, plugin-react to v6, vite-node to v6 ([#698](https://github.com/sanity-io/cli/pull/698)) ([8d77ae6](https://github.com/sanity-io/cli/commit/8d77ae6981f5b3986d19e928df28891f472baa03))

## [1.3.4](https://github.com/sanity-io/cli/compare/cli-core-v1.3.3...cli-core-v1.3.4)

_2026-06-03_

### Bug Fixes

- ensure babel-plugin-react-compiler is a peer dependency ([#1175](https://github.com/sanity-io/cli/pull/1175)) ([d2de934](https://github.com/sanity-io/cli/commit/d2de934fa3bfbe3d82ca37ad9db3eae567677a4b))
- **deps:** update dependency get-it to ^8.7.2 ([#1174](https://github.com/sanity-io/cli/pull/1174)) ([e704aaa](https://github.com/sanity-io/cli/commit/e704aaa2c8c4b2adee38d8a776f1156f34e92fe3))

## [1.3.3](https://github.com/sanity-io/cli/compare/cli-core-v1.3.2...cli-core-v1.3.3)

_2026-06-02_

### Bug Fixes

- add missing changeset for `@sanity/cli-core` ([#1153](https://github.com/sanity-io/cli/pull/1153)) ([ef5b390](https://github.com/sanity-io/cli/commit/ef5b390a439ca8612584ce1c3c1f7d4dbab8172f))

## [1.3.2](https://github.com/sanity-io/cli/compare/cli-core-v1.3.1...cli-core-v1.3.2)

_2026-05-07_

### Bug Fixes

- Move getLocalPackageVersion to cli-core ([#1053](https://github.com/sanity-io/cli/pull/1053)) ([02eb330](https://github.com/sanity-io/cli/commit/02eb330c66e1ea14dcf72cd3fdbffec2d10b0b04))

## [1.3.1](https://github.com/sanity-io/cli/compare/cli-core-v1.3.0...cli-core-v1.3.1)

_2026-05-04_

### Bug Fixes

- [#902](https://github.com/sanity-io/cli/pull/902) [`5b86d79`](https://github.com/sanity-io/cli/commit/5b86d7983642faa8d03425880c20641453d052eb) Thanks [@mttdnt](https://github.com/mttdnt)! - remove @sanity/telemetry as a peer dependency

## [1.3.0](https://github.com/sanity-io/cli/compare/cli-core-v1.2.1...cli-core-v1.3.0) (2026-03-30)

### Features

- upgrade eslint to v10 with dual v9/v10 support ([#823](https://github.com/sanity-io/cli/issues/823)) ([f3c9d9d](https://github.com/sanity-io/cli/commit/f3c9d9da4816f6300f8bb5d1fda6a00a2c58b95d))

### Bug Fixes

- **deps:** update @sanity/telemetry to v0.9.0 ([#777](https://github.com/sanity-io/cli/issues/777)) ([fc44e3e](https://github.com/sanity-io/cli/commit/fc44e3e9fe6b6a750daa576b30e979c83622cdab))
- exclude test fixtures from npm published packages ([#834](https://github.com/sanity-io/cli/issues/834)) ([699f3f1](https://github.com/sanity-io/cli/commit/699f3f1506ca4491b06a96946bdd047e9eac64a7))

### Documentation

- define exit code convention and add exitCodes constant ([#784](https://github.com/sanity-io/cli/issues/784)) ([133be82](https://github.com/sanity-io/cli/commit/133be82f2a246f5cc1573c8e2733d50a2b2ea746))

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @sanity/eslint-config-cli bumped to 1.1.0

## [1.2.1](https://github.com/sanity-io/cli/compare/cli-core-v1.2.0...cli-core-v1.2.1) (2026-03-24)

### Bug Fixes

- **telemetry:** scope consent cache by auth token ([#751](https://github.com/sanity-io/cli/issues/751)) ([86f3285](https://github.com/sanity-io/cli/commit/86f3285b6902fa61f15d85f340669d42efa7796f))

## [1.2.0](https://github.com/sanity-io/cli/compare/cli-core-v1.1.3...cli-core-v1.2.0) (2026-03-19)

### Features

- **debug:** improve output format, allow running outside project ([#733](https://github.com/sanity-io/cli/issues/733)) ([f2f2e2f](https://github.com/sanity-io/cli/commit/f2f2e2f31c2bdebf3cb138074ed92b2c0979aa09))

### Bug Fixes

- **mcp:** use explicit mode for setupMCP during init ([#744](https://github.com/sanity-io/cli/issues/744)) ([e11f495](https://github.com/sanity-io/cli/commit/e11f49543cd5281434f0a0bff91d2badd3b32883))
- support non-interactive mode for app templates and fix isInteractive CI detection ([#735](https://github.com/sanity-io/cli/issues/735)) ([ff9f15f](https://github.com/sanity-io/cli/commit/ff9f15f3f7a599b3bb06dbd25117e2d865623123))

## [1.1.3](https://github.com/sanity-io/cli/compare/cli-core-v1.1.2...cli-core-v1.1.3) (2026-03-18)

### Bug Fixes

- load all env vars for schema extract ([#725](https://github.com/sanity-io/cli/issues/725)) ([67ee0a5](https://github.com/sanity-io/cli/commit/67ee0a5d25a7f01f3aebf7039407e43485aa0297))
- use JSDOM Abort\* APIs when mocking browser environments ([#712](https://github.com/sanity-io/cli/issues/712)) ([22ae850](https://github.com/sanity-io/cli/commit/22ae8500912b35d974956887d4d5cdb89c1f1d84))

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @sanity/eslint-config-cli bumped to 1.0.1

## [1.1.2](https://github.com/sanity-io/cli/compare/cli-core-v1.1.1...cli-core-v1.1.2) (2026-03-13)

### Bug Fixes

- **cli-core:** defer JSDOM creation to first getBrowserStubs() call ([#676](https://github.com/sanity-io/cli/issues/676)) ([c059421](https://github.com/sanity-io/cli/commit/c0594214c53706b838ff7d6df91f3b37631d97a7))
- schema extract causing Element is not defined error ([#672](https://github.com/sanity-io/cli/issues/672)) ([23a360e](https://github.com/sanity-io/cli/commit/23a360e0aef7c6edd581eb870e5927dbfe9ef336))
- tsconfig paths not respected in the sanity config ([#669](https://github.com/sanity-io/cli/issues/669)) ([7ecf06b](https://github.com/sanity-io/cli/commit/7ecf06b61781f449081a618c70203d2223b6e47c))

## [1.1.1](https://github.com/sanity-io/cli/compare/cli-core-v1.1.0...cli-core-v1.1.1) (2026-03-13)

### Bug Fixes

- resolve react-dom/server and @sanity/ui from studio workDir ([#657](https://github.com/sanity-io/cli/issues/657)) ([ce07d42](https://github.com/sanity-io/cli/commit/ce07d42e67acd906a3b585c4a62c031ea6c53bee))

## [1.1.0](https://github.com/sanity-io/cli/compare/cli-core-v1.0.1...cli-core-v1.1.0) (2026-03-12)

### Features

- **mcp:** improve mcp setup process ([#630](https://github.com/sanity-io/cli/issues/630)) ([27d8ba8](https://github.com/sanity-io/cli/commit/27d8ba86a8f506c8a56773fb65438ef6d33aae38))

### Bug Fixes

- don't treat user aborts as telemetry errors ([#624](https://github.com/sanity-io/cli/issues/624)) ([6cc7682](https://github.com/sanity-io/cli/commit/6cc7682030a7dea9dfb9a80aa691a2cfb52444b9))
- mock getUserConfig in telemetry test and update debug namespace ([#631](https://github.com/sanity-io/cli/issues/631)) ([2f03a4c](https://github.com/sanity-io/cli/commit/2f03a4c797d8f4110b03a1d19f9ad18a63a2bcd5))

## [1.0.1](https://github.com/sanity-io/cli/compare/cli-core-v1.0.0...cli-core-v1.0.1) (2026-03-11)

### Bug Fixes

- inline typegen types to avoid circular deps ([#608](https://github.com/sanity-io/cli/issues/608)) ([f7e0020](https://github.com/sanity-io/cli/commit/f7e00209421cda3281daa9c8c3f842310b935eca))

## [1.0.0](https://github.com/sanity-io/cli/compare/cli-core-v0.1.0...cli-core-v1.0.0) (2026-03-10)

### ⚠ BREAKING CHANGES

- **cli-core:** Renamed members: `setConfig` → `setCliUserConfig`, `getConfig` → `getCliUserConfig`
- refactor promisyWorker to take a url instead of a worker ([#477](https://github.com/sanity-io/cli/issues/477))
- add ux core helpers ([#219](https://github.com/sanity-io/cli/issues/219))

### Features

- add `--project-id` flag + prompts for dataset commands ([#500](https://github.com/sanity-io/cli/issues/500)) ([b264fa2](https://github.com/sanity-io/cli/commit/b264fa2b6996cbd195620ee730fd9bc6e6f12288))
- add `--project-id`, `--dataset` flag to all relevant commands ([#548](https://github.com/sanity-io/cli/issues/548)) ([3e77ceb](https://github.com/sanity-io/cli/commit/3e77ceb7c47266460007f21eb91c9603b3647f39))
- add a eslint-config-cli package ([#226](https://github.com/sanity-io/cli/issues/226)) ([2980003](https://github.com/sanity-io/cli/commit/2980003fc8d1b3935f436f7e29c00207e65db6fc))
- add cli core package for shared utils ([#61](https://github.com/sanity-io/cli/issues/61)) ([5d2af2a](https://github.com/sanity-io/cli/commit/5d2af2a8704f5ecfa73fb3d547e4671509fdbcdf))
- add cli-test package for test helpers ([#62](https://github.com/sanity-io/cli/issues/62)) ([e84a0bf](https://github.com/sanity-io/cli/commit/e84a0bfcf14fbcc2e5f7b3f97911e421b82bcf05))
- add debug command ([#70](https://github.com/sanity-io/cli/issues/70)) ([4edb88d](https://github.com/sanity-io/cli/commit/4edb88d340d21150341b7d2a6197fb772b4fb395))
- add import studio config util ([#185](https://github.com/sanity-io/cli/issues/185)) ([c1be611](https://github.com/sanity-io/cli/commit/c1be61110e7bb954ebdf580753dcdb555dcf55db))
- add typegen generate command ([#340](https://github.com/sanity-io/cli/issues/340)) ([3230469](https://github.com/sanity-io/cli/commit/32304690cedcb4215e02d128e90576a56846cc16))
- add ux core helpers ([#219](https://github.com/sanity-io/cli/issues/219)) ([d2a7d78](https://github.com/sanity-io/cli/commit/d2a7d7858a1c83792a02abb2cd95fe44cbe3b6ed))
- allow making telemetry calls from CLI ([#346](https://github.com/sanity-io/cli/issues/346)) ([41ef21e](https://github.com/sanity-io/cli/commit/41ef21eb1c3d6c1854b91bb0c953aa8596e39566))
- **cli-core:** add non-interactive environment detection for prompts ([#470](https://github.com/sanity-io/cli/issues/470)) ([e9dc8fb](https://github.com/sanity-io/cli/commit/e9dc8fbc8c57b7b99d27fdf5ec6b1aa92a7ca740))
- **cli-core:** export requester with shared middleware ([#451](https://github.com/sanity-io/cli/issues/451)) ([c506e8a](https://github.com/sanity-io/cli/commit/c506e8aa4a5b477b0f343b7408eb603b6d469cb1))
- **cli-core:** improve and reduce `@sanity/cli-core` public API ([#546](https://github.com/sanity-io/cli/issues/546)) ([e861a86](https://github.com/sanity-io/cli/commit/e861a861937e4b690e3d20798a0fc1cb2223135e))
- **cli:** add start command ([#46](https://github.com/sanity-io/cli/issues/46)) ([86c7b24](https://github.com/sanity-io/cli/commit/86c7b2436eee27294670d5f3129440c110192fb7))
- **dataset:** add embeddings configuration commands ([35c720d](https://github.com/sanity-io/cli/commit/35c720d43bb0ef795dbf624ea2475c5d83a6689e))
- **deploy:** add app manifest ([#274](https://github.com/sanity-io/cli/issues/274)) ([712650d](https://github.com/sanity-io/cli/commit/712650db1add4855dc9c849954e2b51b95b4ff3d))
- **dev:** missing critical features for `dev` command ([#442](https://github.com/sanity-io/cli/issues/442)) ([1acf0b0](https://github.com/sanity-io/cli/commit/1acf0b0be58dcfe87e7d2d8b7430389884bc16d4))
- **documents:** add documents get command ([#84](https://github.com/sanity-io/cli/issues/84)) ([aeea660](https://github.com/sanity-io/cli/commit/aeea66066d688a5929f2f042e1e3977ec748224c))
- **exec:** move cliClient ([#180](https://github.com/sanity-io/cli/issues/180)) ([47c89ea](https://github.com/sanity-io/cli/commit/47c89ea08ebceb575cb375f02b62ba5ccbf2f7c2))
- **graphql:** add graphql list command ([#139](https://github.com/sanity-io/cli/issues/139)) ([c77149e](https://github.com/sanity-io/cli/commit/c77149e8bab14938e2974d34d5b088157fd6f9b8))
- **graphql:** migrate graphql undeploy command ([#194](https://github.com/sanity-io/cli/issues/194)) ([3915139](https://github.com/sanity-io/cli/commit/39151391c3b557a53ed26e03016d9b7f7683285a))
- **hook:** add hook create command ([#74](https://github.com/sanity-io/cli/issues/74)) ([c2126e5](https://github.com/sanity-io/cli/commit/c2126e5e06fdb8500a6dc866285bcd27edc220f9))
- **init:** migration of init command setup, plan/coupon logic, and authentication logic ([#199](https://github.com/sanity-io/cli/issues/199)) ([012168e](https://github.com/sanity-io/cli/commit/012168eb03ab7e309918206511dc60c21dea573f))
- make telemetry calls in commands ([#347](https://github.com/sanity-io/cli/issues/347)) ([6e22909](https://github.com/sanity-io/cli/commit/6e229091b41e581bf3ebe4be3540dca5a5b5c9c8))
- **media:** add media create-aspect command ([#144](https://github.com/sanity-io/cli/issues/144)) ([ea8224f](https://github.com/sanity-io/cli/commit/ea8224fccf50923134991effd1395ab6b800ece9))
- migrate schema deploy ([#242](https://github.com/sanity-io/cli/issues/242)) ([268b256](https://github.com/sanity-io/cli/commit/268b2560dd189663498df40abe39f9149ccbc6b7))
- move mock browser utils ([#175](https://github.com/sanity-io/cli/issues/175)) ([db43757](https://github.com/sanity-io/cli/commit/db437572b2aaeba2920a419c9c55966567495751))
- move tree util to core package ([#208](https://github.com/sanity-io/cli/issues/208)) ([83417a2](https://github.com/sanity-io/cli/commit/83417a2a004338e62a5f898f733c4d1732b36e9b))
- parse cli config using Zod schema in `createCliConfig` ([547ac52](https://github.com/sanity-io/cli/commit/547ac528f7a762ee2295513eb09f6b2d439d8119))
- refactor promisyWorker to take a url instead of a worker ([#477](https://github.com/sanity-io/cli/issues/477)) ([382820a](https://github.com/sanity-io/cli/commit/382820a51e5e8ce45ff9510c6d8703c6a71b1a91))
- **schema:** moving latest updates to schema extract command ([#425](https://github.com/sanity-io/cli/issues/425)) ([b4f55ef](https://github.com/sanity-io/cli/commit/b4f55ef4267d3a173c2d11d9942a0608010148ff))
- sdk templates are ESM by default ([#576](https://github.com/sanity-io/cli/issues/576)) ([d31796f](https://github.com/sanity-io/cli/commit/d31796f606edce77d2f5c0f189477159b73e5d13))
- **telemetry:** add telemetry commands ([#75](https://github.com/sanity-io/cli/issues/75)) ([9f0ca66](https://github.com/sanity-io/cli/commit/9f0ca6688b61872c34a2eb396d2865ce3e085230))
- **telemetry:** shows a disclosure in all CLI commands ([#69](https://github.com/sanity-io/cli/issues/69)) ([406024a](https://github.com/sanity-io/cli/commit/406024a2e55cd6ef59432bde22df5f6bd6de04cb))
- **update:** oclif hook to notify of updated versions of CLI ([#374](https://github.com/sanity-io/cli/issues/374)) ([4172cbc](https://github.com/sanity-io/cli/commit/4172cbc548d51033208e534d98dd660113d7586d))
- **worker:** adding timeout to promisify worker ([#543](https://github.com/sanity-io/cli/issues/543)) ([ff22edc](https://github.com/sanity-io/cli/commit/ff22edcb3b3530ffad2e6ceb0c3a8107b9fc1243))

### Bug Fixes

- add more debug logging ([#437](https://github.com/sanity-io/cli/issues/437)) ([687bcbf](https://github.com/sanity-io/cli/commit/687bcbf2f00a0f8ccc5187a5b4a8ae41b166f1e8))
- add no-console lint rule ([7823696](https://github.com/sanity-io/cli/commit/78236965ebdd784d01384b96b23bc590eeaaa325))
- allow commands to run outside project context with --project-id/--dataset flags ([#558](https://github.com/sanity-io/cli/issues/558)) ([b3281c0](https://github.com/sanity-io/cli/commit/b3281c07a52493e280f53e56d6b7d1fabc11460a))
- allow not getting default imports from importModule ([#521](https://github.com/sanity-io/cli/issues/521)) ([f6d8ba9](https://github.com/sanity-io/cli/commit/f6d8ba9760109414ebb0d4af04fd8726fafa92ab))
- allow passing more client options to methods ([#120](https://github.com/sanity-io/cli/issues/120)) ([5c131aa](https://github.com/sanity-io/cli/commit/5c131aa50ea24f017d74db89bf9675a52bf0b3a1))
- **build:** fixes issue with app build not failing for missing deps ([#409](https://github.com/sanity-io/cli/issues/409)) ([7a266fd](https://github.com/sanity-io/cli/commit/7a266fdf9fd6ad0acafcbd6770354a838b3d655e))
- **cli:** align minimum node version in package with runtime check ([#30](https://github.com/sanity-io/cli/issues/30)) ([e64d763](https://github.com/sanity-io/cli/commit/e64d763c73d95b8c2e6d7bef11494b8db06a1322))
- **core:** add typegen to CLI config type ([#283](https://github.com/sanity-io/cli/issues/283)) ([11be33a](https://github.com/sanity-io/cli/commit/11be33a11fb90160dbdb0fa142275ce75f73f175))
- **core:** fixes issue with resolving plugins in studio config ([#349](https://github.com/sanity-io/cli/issues/349)) ([71689bf](https://github.com/sanity-io/cli/commit/71689bf6e0f36590d61b03c37c90527a61ec8224))
- **core:** fixes issues with loading cli config ([#137](https://github.com/sanity-io/cli/issues/137)) ([8cf088e](https://github.com/sanity-io/cli/commit/8cf088e4afc06247dc82c09a6bceeb2b89f06c8b))
- **core:** re-add chalk dependency ([#395](https://github.com/sanity-io/cli/issues/395)) ([b51f986](https://github.com/sanity-io/cli/commit/b51f9862238785e47f4e65766061156706e64bf3))
- **deps:** update dependency @inquirer/prompts to ^8.2.0 ([#342](https://github.com/sanity-io/cli/issues/342)) ([e4bdbe2](https://github.com/sanity-io/cli/commit/e4bdbe2d6e632043f31bcafed118eeee036852cc))
- **deps:** update dependency @inquirer/prompts to ^8.3.0 ([#519](https://github.com/sanity-io/cli/issues/519)) ([d13245c](https://github.com/sanity-io/cli/commit/d13245c80de94728e3b5d07cbb7caceda48cf9de))
- **deps:** update dependency @sanity/types to v5 ([#269](https://github.com/sanity-io/cli/issues/269)) ([77f0617](https://github.com/sanity-io/cli/commit/77f0617a8f9c20998b69d54e0397eb6008fca5ea))
- **deps:** update dependency debug to ^4.4.3 ([#154](https://github.com/sanity-io/cli/issues/154)) ([f1cf942](https://github.com/sanity-io/cli/commit/f1cf942572ba47b5f91652748fdfa05eecc8260d))
- **deps:** update dependency vite to ^7.1.6 ([#136](https://github.com/sanity-io/cli/issues/136)) ([acf30f9](https://github.com/sanity-io/cli/commit/acf30f93345efe17572b83babbe9ebdb80917223))
- **deps:** update dependency vite to v7 ([#133](https://github.com/sanity-io/cli/issues/133)) ([fd96f03](https://github.com/sanity-io/cli/commit/fd96f032e7f78fe5df45646dc70300953426c700))
- **deps:** update oclif-tooling ([#116](https://github.com/sanity-io/cli/issues/116)) ([26a92ee](https://github.com/sanity-io/cli/commit/26a92eeeccbf6b92ab91fa08fedd09f2823cd8a3))
- **deps:** update oclif-tooling ([#210](https://github.com/sanity-io/cli/issues/210)) ([66f8c47](https://github.com/sanity-io/cli/commit/66f8c47c6abac9aefbdd5d41ef0253d1ccf413b9))
- **deps:** update sanity-tooling ([#117](https://github.com/sanity-io/cli/issues/117)) ([7543a82](https://github.com/sanity-io/cli/commit/7543a82ae8f9eb8e8acc759b6eda567fc2b49064))
- **deps:** update sanity-tooling ([#260](https://github.com/sanity-io/cli/issues/260)) ([c1d7c9d](https://github.com/sanity-io/cli/commit/c1d7c9d130a54f32aa85b3815a1dcecce73530af))
- **deps:** update sanity-tooling ([#292](https://github.com/sanity-io/cli/issues/292)) ([dfacca8](https://github.com/sanity-io/cli/commit/dfacca832f94a94b00e898b315e3fef567c90026))
- **deps:** update sanity-tooling ([#311](https://github.com/sanity-io/cli/issues/311)) ([51476f4](https://github.com/sanity-io/cli/commit/51476f4f47a004b7dc5b2ce0f9cf3e2be1a13b40))
- **deps:** update sanity-tooling to ^5.6.0 ([#324](https://github.com/sanity-io/cli/issues/324)) ([85d115e](https://github.com/sanity-io/cli/commit/85d115efc7e73d3a2a32dc56db23ab9422cc98cf))
- **documents:** fixes documents validate not working ([#386](https://github.com/sanity-io/cli/issues/386)) ([9a3337b](https://github.com/sanity-io/cli/commit/9a3337bd1d6c4af799bd1ef729414f45de2e8d8a))
- don't throw an error when telemetry is not initialized ([#518](https://github.com/sanity-io/cli/issues/518)) ([2b5b83f](https://github.com/sanity-io/cli/commit/2b5b83fd03db7c6e5add11b8e77767e4da2f3fca))
- issue with reading sanity config in various situations ([#460](https://github.com/sanity-io/cli/issues/460)) ([2a19272](https://github.com/sanity-io/cli/commit/2a1927290014aa901e067f4ad92bb41ecb0f2c66))
- issues reading CLI config in CJS project ([#428](https://github.com/sanity-io/cli/issues/428)) ([42701d0](https://github.com/sanity-io/cli/commit/42701d001f46fe89761544725e668b070079f5ac))
- **manifest:** fixes manifest extract not working ([#382](https://github.com/sanity-io/cli/issues/382)) ([3d14632](https://github.com/sanity-io/cli/commit/3d14632ec71ba731214356e755ce0e0194d46f7f))
- **schema:** fixes schema extract command ([#375](https://github.com/sanity-io/cli/issues/375)) ([6382401](https://github.com/sanity-io/cli/commit/63824011f8cd64bb2f0ec422e51701fc4c8e6140))
- token logic for `getCliClient()` ([#322](https://github.com/sanity-io/cli/issues/322)) ([d62eeda](https://github.com/sanity-io/cli/commit/d62eeda5004eb70db5ce0a74813fb64a1ebb114d))
- use `stdin`, not `stdout` for interactive checks ([#479](https://github.com/sanity-io/cli/issues/479)) ([287c082](https://github.com/sanity-io/cli/commit/287c0829cb9434239f1fb04f2ce301780653d7b0))

### Performance Improvements

- cache reading cli config multiple times ([#506](https://github.com/sanity-io/cli/issues/506)) ([6222972](https://github.com/sanity-io/cli/commit/62229723b612fffd4da6d8621e29d4a0606c1e08))
- speed up graphql commands ([#502](https://github.com/sanity-io/cli/issues/502)) ([a52d59b](https://github.com/sanity-io/cli/commit/a52d59bbd8a1d621f942d1285eb593669de29326))

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @sanity/eslint-config-cli bumped to 1.0.0

## [0.1.0-alpha.19](https://github.com/sanity-io/cli/compare/cli-core-v0.1.0-alpha.18...cli-core-v0.1.0-alpha.19) (2026-03-03)

### Bug Fixes

- allow not getting default imports from importModule ([#521](https://github.com/sanity-io/cli/issues/521)) ([f6d8ba9](https://github.com/sanity-io/cli/commit/f6d8ba9760109414ebb0d4af04fd8726fafa92ab))
- don't throw an error when telemetry is not initialized ([#518](https://github.com/sanity-io/cli/issues/518)) ([2b5b83f](https://github.com/sanity-io/cli/commit/2b5b83fd03db7c6e5add11b8e77767e4da2f3fca))

## [0.1.0-alpha.18](https://github.com/sanity-io/cli/compare/cli-core-v0.1.0-alpha.17...cli-core-v0.1.0-alpha.18) (2026-03-03)

### Features

- add `--project-id` flag + prompts for dataset commands ([#500](https://github.com/sanity-io/cli/issues/500)) ([b264fa2](https://github.com/sanity-io/cli/commit/b264fa2b6996cbd195620ee730fd9bc6e6f12288))
- **dev:** missing critical features for `dev` command ([#442](https://github.com/sanity-io/cli/issues/442)) ([1acf0b0](https://github.com/sanity-io/cli/commit/1acf0b0be58dcfe87e7d2d8b7430389884bc16d4))

### Bug Fixes

- **deps:** update dependency @inquirer/prompts to ^8.3.0 ([#519](https://github.com/sanity-io/cli/issues/519)) ([d13245c](https://github.com/sanity-io/cli/commit/d13245c80de94728e3b5d07cbb7caceda48cf9de))

### Performance Improvements

- cache reading cli config multiple times ([#506](https://github.com/sanity-io/cli/issues/506)) ([6222972](https://github.com/sanity-io/cli/commit/62229723b612fffd4da6d8621e29d4a0606c1e08))

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @sanity/eslint-config-cli bumped to 0.0.0-alpha.4

## [0.1.0-alpha.17](https://github.com/sanity-io/cli/compare/cli-core-v0.1.0-alpha.16...cli-core-v0.1.0-alpha.17) (2026-03-02)

### ⚠ BREAKING CHANGES

- refactor promisyWorker to take a url instead of a worker ([#477](https://github.com/sanity-io/cli/issues/477))

### Features

- **cli-core:** add non-interactive environment detection for prompts ([#470](https://github.com/sanity-io/cli/issues/470)) ([e9dc8fb](https://github.com/sanity-io/cli/commit/e9dc8fbc8c57b7b99d27fdf5ec6b1aa92a7ca740))
- **dataset:** add embeddings configuration commands ([35c720d](https://github.com/sanity-io/cli/commit/35c720d43bb0ef795dbf624ea2475c5d83a6689e))
- refactor promisyWorker to take a url instead of a worker ([#477](https://github.com/sanity-io/cli/issues/477)) ([382820a](https://github.com/sanity-io/cli/commit/382820a51e5e8ce45ff9510c6d8703c6a71b1a91))

### Bug Fixes

- use `stdin`, not `stdout` for interactive checks ([#479](https://github.com/sanity-io/cli/issues/479)) ([287c082](https://github.com/sanity-io/cli/commit/287c0829cb9434239f1fb04f2ce301780653d7b0))

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @sanity/eslint-config-cli bumped to 0.0.0-alpha.3

## [0.1.0-alpha.16](https://github.com/sanity-io/cli/compare/cli-core-v0.1.0-alpha.15...cli-core-v0.1.0-alpha.16) (2026-02-24)

### Bug Fixes

- issue with reading sanity config in various situations ([#460](https://github.com/sanity-io/cli/issues/460)) ([2a19272](https://github.com/sanity-io/cli/commit/2a1927290014aa901e067f4ad92bb41ecb0f2c66))

## [0.1.0-alpha.15](https://github.com/sanity-io/cli/compare/cli-core-v0.1.0-alpha.14...cli-core-v0.1.0-alpha.15) (2026-02-23)

### Features

- **cli-core:** export requester with shared middleware ([#451](https://github.com/sanity-io/cli/issues/451)) ([c506e8a](https://github.com/sanity-io/cli/commit/c506e8aa4a5b477b0f343b7408eb603b6d469cb1))

### Bug Fixes

- issues reading CLI config in CJS project ([#428](https://github.com/sanity-io/cli/issues/428)) ([42701d0](https://github.com/sanity-io/cli/commit/42701d001f46fe89761544725e668b070079f5ac))

## [0.1.0-alpha.14](https://github.com/sanity-io/cli/compare/cli-core-v0.1.0-alpha.13...cli-core-v0.1.0-alpha.14) (2026-02-19)

### Bug Fixes

- add more debug logging ([#437](https://github.com/sanity-io/cli/issues/437)) ([687bcbf](https://github.com/sanity-io/cli/commit/687bcbf2f00a0f8ccc5187a5b4a8ae41b166f1e8))

## [0.1.0-alpha.13](https://github.com/sanity-io/cli/compare/cli-core-v0.1.0-alpha.12...cli-core-v0.1.0-alpha.13) (2026-02-18)

### Features

- **schema:** moving latest updates to schema extract command ([#425](https://github.com/sanity-io/cli/issues/425)) ([b4f55ef](https://github.com/sanity-io/cli/commit/b4f55ef4267d3a173c2d11d9942a0608010148ff))

## [0.1.0-alpha.12](https://github.com/sanity-io/cli/compare/cli-core-v0.1.0-alpha.11...cli-core-v0.1.0-alpha.12) (2026-02-13)

### Features

- **update:** oclif hook to notify of updated versions of CLI ([#374](https://github.com/sanity-io/cli/issues/374)) ([4172cbc](https://github.com/sanity-io/cli/commit/4172cbc548d51033208e534d98dd660113d7586d))

### Bug Fixes

- **build:** fixes issue with app build not failing for missing deps ([#409](https://github.com/sanity-io/cli/issues/409)) ([7a266fd](https://github.com/sanity-io/cli/commit/7a266fdf9fd6ad0acafcbd6770354a838b3d655e))
- **manifest:** fixes manifest extract not working ([#382](https://github.com/sanity-io/cli/issues/382)) ([3d14632](https://github.com/sanity-io/cli/commit/3d14632ec71ba731214356e755ce0e0194d46f7f))

## [0.1.0-alpha.11](https://github.com/sanity-io/cli/compare/cli-core-v0.1.0-alpha.10...cli-core-v0.1.0-alpha.11) (2026-02-05)

### Bug Fixes

- **core:** re-add chalk dependency ([#395](https://github.com/sanity-io/cli/issues/395)) ([b51f986](https://github.com/sanity-io/cli/commit/b51f9862238785e47f4e65766061156706e64bf3))

## [0.1.0-alpha.10](https://github.com/sanity-io/cli/compare/cli-core-v0.1.0-alpha.9...cli-core-v0.1.0-alpha.10) (2026-02-05)

### Bug Fixes

- add no-console lint rule ([7823696](https://github.com/sanity-io/cli/commit/78236965ebdd784d01384b96b23bc590eeaaa325))

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @sanity/eslint-config-cli bumped to 0.0.0-alpha.2

## [0.1.0-alpha.9](https://github.com/sanity-io/cli/compare/cli-core-v0.1.0-alpha.8...cli-core-v0.1.0-alpha.9) (2026-02-05)

### Features

- add typegen generate command ([#340](https://github.com/sanity-io/cli/issues/340)) ([3230469](https://github.com/sanity-io/cli/commit/32304690cedcb4215e02d128e90576a56846cc16))
- allow making telemetry calls from CLI ([#346](https://github.com/sanity-io/cli/issues/346)) ([41ef21e](https://github.com/sanity-io/cli/commit/41ef21eb1c3d6c1854b91bb0c953aa8596e39566))
- make telemetry calls in commands ([#347](https://github.com/sanity-io/cli/issues/347)) ([6e22909](https://github.com/sanity-io/cli/commit/6e229091b41e581bf3ebe4be3540dca5a5b5c9c8))

### Bug Fixes

- **core:** fixes issue with resolving plugins in studio config ([#349](https://github.com/sanity-io/cli/issues/349)) ([71689bf](https://github.com/sanity-io/cli/commit/71689bf6e0f36590d61b03c37c90527a61ec8224))
- **deps:** update dependency @inquirer/prompts to ^8.2.0 ([#342](https://github.com/sanity-io/cli/issues/342)) ([e4bdbe2](https://github.com/sanity-io/cli/commit/e4bdbe2d6e632043f31bcafed118eeee036852cc))
- **documents:** fixes documents validate not working ([#386](https://github.com/sanity-io/cli/issues/386)) ([9a3337b](https://github.com/sanity-io/cli/commit/9a3337bd1d6c4af799bd1ef729414f45de2e8d8a))
- **schema:** fixes schema extract command ([#375](https://github.com/sanity-io/cli/issues/375)) ([6382401](https://github.com/sanity-io/cli/commit/63824011f8cd64bb2f0ec422e51701fc4c8e6140))

## [0.1.0-alpha.8](https://github.com/sanity-io/cli/compare/cli-core-v0.1.0-alpha.7...cli-core-v0.1.0-alpha.8) (2026-01-23)

### Bug Fixes

- **deps:** update sanity-tooling to ^5.6.0 ([#324](https://github.com/sanity-io/cli/issues/324)) ([85d115e](https://github.com/sanity-io/cli/commit/85d115efc7e73d3a2a32dc56db23ab9422cc98cf))
- token logic for `getCliClient()` ([#322](https://github.com/sanity-io/cli/issues/322)) ([d62eeda](https://github.com/sanity-io/cli/commit/d62eeda5004eb70db5ce0a74813fb64a1ebb114d))

## [0.1.0-alpha.7](https://github.com/sanity-io/cli/compare/cli-core-v0.1.0-alpha.6...cli-core-v0.1.0-alpha.7) (2026-01-20)

### Bug Fixes

- **deps:** update sanity-tooling ([#292](https://github.com/sanity-io/cli/issues/292)) ([dfacca8](https://github.com/sanity-io/cli/commit/dfacca832f94a94b00e898b315e3fef567c90026))
- **deps:** update sanity-tooling ([#311](https://github.com/sanity-io/cli/issues/311)) ([51476f4](https://github.com/sanity-io/cli/commit/51476f4f47a004b7dc5b2ce0f9cf3e2be1a13b40))

## [0.1.0-alpha.6](https://github.com/sanity-io/cli/compare/cli-core-v0.1.0-alpha.5...cli-core-v0.1.0-alpha.6) (2026-01-16)

### Features

- **deploy:** add app manifest ([#274](https://github.com/sanity-io/cli/issues/274)) ([712650d](https://github.com/sanity-io/cli/commit/712650db1add4855dc9c849954e2b51b95b4ff3d))

### Bug Fixes

- **core:** add typegen to CLI config type ([#283](https://github.com/sanity-io/cli/issues/283)) ([11be33a](https://github.com/sanity-io/cli/commit/11be33a11fb90160dbdb0fa142275ce75f73f175))

## [0.1.0-alpha.5](https://github.com/sanity-io/cli/compare/cli-core-v0.1.0-alpha.4...cli-core-v0.1.0-alpha.5) (2026-01-09)

### Features

- migrate schema deploy ([#242](https://github.com/sanity-io/cli/issues/242)) ([268b256](https://github.com/sanity-io/cli/commit/268b2560dd189663498df40abe39f9149ccbc6b7))

### Bug Fixes

- **deps:** update dependency @sanity/types to v5 ([#269](https://github.com/sanity-io/cli/issues/269)) ([77f0617](https://github.com/sanity-io/cli/commit/77f0617a8f9c20998b69d54e0397eb6008fca5ea))
- **deps:** update sanity-tooling ([#260](https://github.com/sanity-io/cli/issues/260)) ([c1d7c9d](https://github.com/sanity-io/cli/commit/c1d7c9d130a54f32aa85b3815a1dcecce73530af))

## [0.1.0-alpha.4](https://github.com/sanity-io/cli/compare/cli-core-v0.1.0-alpha.3...cli-core-v0.1.0-alpha.4) (2025-12-30)

### Features

- add a eslint-config-cli package ([#226](https://github.com/sanity-io/cli/issues/226)) ([2980003](https://github.com/sanity-io/cli/commit/2980003fc8d1b3935f436f7e29c00207e65db6fc))

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - @sanity/eslint-config-cli bumped to 0.0.0-alpha.1

## [0.1.0-alpha.3](https://github.com/sanity-io/cli/compare/cli-core-v0.0.2-alpha.3...cli-core-v0.1.0-alpha.3) (2025-12-24)

### ⚠ BREAKING CHANGES

- add ux core helpers ([#219](https://github.com/sanity-io/cli/issues/219))

### Features

- add ux core helpers ([#219](https://github.com/sanity-io/cli/issues/219)) ([d2a7d78](https://github.com/sanity-io/cli/commit/d2a7d7858a1c83792a02abb2cd95fe44cbe3b6ed))
- **graphql:** migrate graphql undeploy command ([#194](https://github.com/sanity-io/cli/issues/194)) ([3915139](https://github.com/sanity-io/cli/commit/39151391c3b557a53ed26e03016d9b7f7683285a))
- **init:** migration of init command setup, plan/coupon logic, and authentication logic ([#199](https://github.com/sanity-io/cli/issues/199)) ([012168e](https://github.com/sanity-io/cli/commit/012168eb03ab7e309918206511dc60c21dea573f))
- move tree util to core package ([#208](https://github.com/sanity-io/cli/issues/208)) ([83417a2](https://github.com/sanity-io/cli/commit/83417a2a004338e62a5f898f733c4d1732b36e9b))

## [0.0.2-alpha.3](https://github.com/sanity-io/cli/compare/cli-core-v0.0.2-alpha.2...cli-core-v0.0.2-alpha.3) (2025-12-19)

### Bug Fixes

- **deps:** update oclif-tooling ([#210](https://github.com/sanity-io/cli/issues/210)) ([66f8c47](https://github.com/sanity-io/cli/commit/66f8c47c6abac9aefbdd5d41ef0253d1ccf413b9))

## [0.0.2-alpha.2](https://github.com/sanity-io/cli/compare/cli-core-v0.0.2-alpha.1...cli-core-v0.0.2-alpha.2) (2025-12-17)

### Features

- add import studio config util ([#185](https://github.com/sanity-io/cli/issues/185)) ([c1be611](https://github.com/sanity-io/cli/commit/c1be61110e7bb954ebdf580753dcdb555dcf55db))
- **exec:** move cliClient ([#180](https://github.com/sanity-io/cli/issues/180)) ([47c89ea](https://github.com/sanity-io/cli/commit/47c89ea08ebceb575cb375f02b62ba5ccbf2f7c2))
- **graphql:** add graphql list command ([#139](https://github.com/sanity-io/cli/issues/139)) ([c77149e](https://github.com/sanity-io/cli/commit/c77149e8bab14938e2974d34d5b088157fd6f9b8))
- **media:** add media create-aspect command ([#144](https://github.com/sanity-io/cli/issues/144)) ([ea8224f](https://github.com/sanity-io/cli/commit/ea8224fccf50923134991effd1395ab6b800ece9))
- move mock browser utils ([#175](https://github.com/sanity-io/cli/issues/175)) ([db43757](https://github.com/sanity-io/cli/commit/db437572b2aaeba2920a419c9c55966567495751))
- parse cli config using Zod schema in `createCliConfig` ([547ac52](https://github.com/sanity-io/cli/commit/547ac528f7a762ee2295513eb09f6b2d439d8119))

### Bug Fixes

- **core:** fixes issues with loading cli config ([#137](https://github.com/sanity-io/cli/issues/137)) ([8cf088e](https://github.com/sanity-io/cli/commit/8cf088e4afc06247dc82c09a6bceeb2b89f06c8b))
- **deps:** update dependency debug to ^4.4.3 ([#154](https://github.com/sanity-io/cli/issues/154)) ([f1cf942](https://github.com/sanity-io/cli/commit/f1cf942572ba47b5f91652748fdfa05eecc8260d))
- **deps:** update dependency vite to ^7.1.6 ([#136](https://github.com/sanity-io/cli/issues/136)) ([acf30f9](https://github.com/sanity-io/cli/commit/acf30f93345efe17572b83babbe9ebdb80917223))
- **deps:** update dependency vite to v7 ([#133](https://github.com/sanity-io/cli/issues/133)) ([fd96f03](https://github.com/sanity-io/cli/commit/fd96f032e7f78fe5df45646dc70300953426c700))
- **deps:** update sanity-tooling ([#117](https://github.com/sanity-io/cli/issues/117)) ([7543a82](https://github.com/sanity-io/cli/commit/7543a82ae8f9eb8e8acc759b6eda567fc2b49064))

## [0.0.2-alpha.1](https://github.com/sanity-io/cli/compare/cli-core-v0.0.2-alpha.0...cli-core-v0.0.2-alpha.1) (2025-09-17)

### Bug Fixes

- allow passing more client options to methods ([#120](https://github.com/sanity-io/cli/issues/120)) ([5c131aa](https://github.com/sanity-io/cli/commit/5c131aa50ea24f017d74db89bf9675a52bf0b3a1))

## [0.0.2-alpha.0](https://github.com/sanity-io/cli/compare/cli-core-v0.0.1-alpha.0...cli-core-v0.0.2-alpha.0) (2025-09-11)

### Bug Fixes

- **deps:** update oclif-tooling ([#116](https://github.com/sanity-io/cli/issues/116)) ([26a92ee](https://github.com/sanity-io/cli/commit/26a92eeeccbf6b92ab91fa08fedd09f2823cd8a3))

## [0.0.1-alpha.0](https://github.com/sanity-io/cli/compare/cli-core-v0.0.0-alpha.0...cli-core-v0.0.1-alpha.0) (2025-09-11)

### Features

- add cli core package for shared utils ([#61](https://github.com/sanity-io/cli/issues/61)) ([5d2af2a](https://github.com/sanity-io/cli/commit/5d2af2a8704f5ecfa73fb3d547e4671509fdbcdf))
- add cli-test package for test helpers ([#62](https://github.com/sanity-io/cli/issues/62)) ([e84a0bf](https://github.com/sanity-io/cli/commit/e84a0bfcf14fbcc2e5f7b3f97911e421b82bcf05))
- add debug command ([#70](https://github.com/sanity-io/cli/issues/70)) ([4edb88d](https://github.com/sanity-io/cli/commit/4edb88d340d21150341b7d2a6197fb772b4fb395))
- **cli:** add start command ([#46](https://github.com/sanity-io/cli/issues/46)) ([86c7b24](https://github.com/sanity-io/cli/commit/86c7b2436eee27294670d5f3129440c110192fb7))
- **documents:** add documents get command ([#84](https://github.com/sanity-io/cli/issues/84)) ([aeea660](https://github.com/sanity-io/cli/commit/aeea66066d688a5929f2f042e1e3977ec748224c))
- **hook:** add hook create command ([#74](https://github.com/sanity-io/cli/issues/74)) ([c2126e5](https://github.com/sanity-io/cli/commit/c2126e5e06fdb8500a6dc866285bcd27edc220f9))
- **telemetry:** add telemetry commands ([#75](https://github.com/sanity-io/cli/issues/75)) ([9f0ca66](https://github.com/sanity-io/cli/commit/9f0ca6688b61872c34a2eb396d2865ce3e085230))
- **telemetry:** shows a disclosure in all CLI commands ([#69](https://github.com/sanity-io/cli/issues/69)) ([406024a](https://github.com/sanity-io/cli/commit/406024a2e55cd6ef59432bde22df5f6bd6de04cb))

### Bug Fixes

- **cli:** align minimum node version in package with runtime check ([#30](https://github.com/sanity-io/cli/issues/30)) ([e64d763](https://github.com/sanity-io/cli/commit/e64d763c73d95b8c2e6d7bef11494b8db06a1322))
