# Change Log

## 8.46.2

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.46.1...cli-v8.46.2)

_2027-01-02_

### Bug Fixes

- **cli:** bound blueprint discovery to the current checkout ([#2693](https://github.com/sanity-io/cli/pull/2693)) ([eb07773](https://github.com/sanity-io/cli/commit/eb07773cc5839b53269486aade3ed1a7e3e6974b))

## 8.46.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.46.0...cli-v8.46.1)

_2026-12-31_

### Bug Fixes

- **cli:** clarify the studio blueprint mode warning ([#2703](https://github.com/sanity-io/cli/pull/2703)) ([57b9044](https://github.com/sanity-io/cli/commit/57b9044779fae22415152512d4b59bf071cd6053))

## 8.46.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.45.4...cli-v8.46.0)

_2026-12-31_

### Features

- **cli:** select a Blueprint Studio by name ([#2705](https://github.com/sanity-io/cli/pull/2705)) ([91d9b56](https://github.com/sanity-io/cli/commit/91d9b56659ff0de16f4f692c2de125438a023a8e))

### Bug Fixes

- **cli:** stop silent Classic fallback in Blueprints mode ([#2687](https://github.com/sanity-io/cli/pull/2687)) ([bc0d2ff](https://github.com/sanity-io/cli/commit/bc0d2ffc73db1a599168bd5a5eccdfd2b6d8ae6c))
- **cli:** require users to delete datasets outside MCP ([#2689](https://github.com/sanity-io/cli/pull/2689)) ([e3624c1](https://github.com/sanity-io/cli/commit/e3624c147e7327429864c409bee46c50f07e220f))
- **cli:** restrict MCP API access changes ([#2694](https://github.com/sanity-io/cli/pull/2694)) ([72059f5](https://github.com/sanity-io/cli/commit/72059f5c370820151c96d4a5c86ba07bbc634356))
- **init:** detect mercurial workspaces without starting hg ([#2696](https://github.com/sanity-io/cli/pull/2696)) ([ebce14c](https://github.com/sanity-io/cli/commit/ebce14c9cf3f84d4dabd70a02ceb573df63dc626))
- **init:** resolve git from path on windows ([#2697](https://github.com/sanity-io/cli/pull/2697)) ([221c52e](https://github.com/sanity-io/cli/commit/221c52ef253019708267dc93a3ea411581044d3a))
- **cli:** confine dataset import asset reads and downloads ([#2699](https://github.com/sanity-io/cli/pull/2699)) ([26a603d](https://github.com/sanity-io/cli/commit/26a603d3efee46ad5e2d7db80dcd1a1964ca1c57))
- **init:** keep remote template writes inside the project ([#2700](https://github.com/sanity-io/cli/pull/2700)) ([0c5a089](https://github.com/sanity-io/cli/commit/0c5a089c308303ff6348d34f245f6c7f2fe0231b))
- **init:** keep generated env files out of remote template commits ([#2701](https://github.com/sanity-io/cli/pull/2701)) ([990c459](https://github.com/sanity-io/cli/commit/990c459e045c10b9d2088f57d2672cc865e25400))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.21.2

## 8.45.4

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.45.3...cli-v8.45.4)

_2026-12-31_

### Bug Fixes

- **codemod:** import icons from their own paths in studio-v7 ([#2674](https://github.com/sanity-io/cli/pull/2674)) ([48fb0b2](https://github.com/sanity-io/cli/commit/48fb0b27957e2bb02a1224c1e71944b12f326524))
- **codemod:** keep accepted packages in the major-upgrades option studio-v7 suggests ([#2675](https://github.com/sanity-io/cli/pull/2675)) ([a5446e4](https://github.com/sanity-io/cli/commit/a5446e45fb72a8bbc3822c7efa2b5fc2eb6a1519))

## 8.45.3

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.45.2...cli-v8.45.3)

_2026-12-30_

### Bug Fixes

- **cli:** use the Blueprint's Stack link in sanity exec ([#2673](https://github.com/sanity-io/cli/pull/2673)) ([7a37c3a](https://github.com/sanity-io/cli/commit/7a37c3a7410fa3ff6da02c2092387f3500c13b4b))
- **codemod:** flag useValidationStatus calls passing the deprecated boolean in studio-v7 ([#2588](https://github.com/sanity-io/cli/pull/2588)) ([4780061](https://github.com/sanity-io/cli/commit/4780061f3b33ef5af8aac385daa1d0b9c8ba2a1b))

## 8.45.2

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.45.1...cli-v8.45.2)

_2026-12-28_

### Bug Fixes

- **cli:** resolve declared studio targets for graphql and schemas ([#2635](https://github.com/sanity-io/cli/pull/2635)) ([ce3d74e](https://github.com/sanity-io/cli/commit/ce3d74e81d8d41873a5a6894170356b2fafaf319))

## 8.45.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.45.0...cli-v8.45.1)

_2026-12-28_

### Bug Fixes

- **cli:** refuse token routes in the mcp `api` policy ([#2634](https://github.com/sanity-io/cli/pull/2634)) ([6aff6fe](https://github.com/sanity-io/cli/commit/6aff6fe2357f17b7c3cb2a6570b6b23d8c96373e))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.21.1

## 8.45.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.44.0...cli-v8.45.0)

_2026-12-28_

### Features

- **build:** warn about secrets in public environment variables and build output ([#2647](https://github.com/sanity-io/cli/pull/2647)) ([3e1646f](https://github.com/sanity-io/cli/commit/3e1646f06a083af6f1cb8f53bfb0bb1aba4f5b3e))

### Bug Fixes

- **cli:** show clear error when export fails during documents validate ([#2665](https://github.com/sanity-io/cli/pull/2665)) ([b9ba539](https://github.com/sanity-io/cli/commit/b9ba539e432064d3ee220ebb87a0584947678be7))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 7.9.0
    - @sanity/cli-core bumped to 3.21.0

## 8.44.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.43.1...cli-v8.44.0)

_2026-12-28_

### Features

- **cli:** add --json flag to sanity datasets list ([#2656](https://github.com/sanity-io/cli/pull/2656)) ([5f1b3f5](https://github.com/sanity-io/cli/commit/5f1b3f58d1ae5c58a00295200dd39a7fda95cd65))

### Bug Fixes

- **cli:** require an interactive terminal for debug secrets ([#2669](https://github.com/sanity-io/cli/pull/2669)) ([ea7e18b](https://github.com/sanity-io/cli/commit/ea7e18b171f1e8e1487f1f1845b78469d70fdc65))
- **cli:** bump @sanity/export to 7.1.2 ([#2668](https://github.com/sanity-io/cli/pull/2668)) ([a21bc9d](https://github.com/sanity-io/cli/commit/a21bc9db970153f0900c774a2274445a69b7b0b8))

## 8.43.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.43.0...cli-v8.43.1)

_2026-12-22_

### Bug Fixes

- **cli:** resolve blueprint bindings when reading studio configs ([#2654](https://github.com/sanity-io/cli/pull/2654)) ([c4252f7](https://github.com/sanity-io/cli/commit/c4252f711a33333391f945701ab05d1f8b6fff12))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.20.1

## 8.43.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.42.0...cli-v8.43.0)

_2026-12-22_

### Features

- **cli:** accept blueprint project resource names in --project ([#2630](https://github.com/sanity-io/cli/pull/2630)) ([db5284b](https://github.com/sanity-io/cli/commit/db5284b212aa1472a7382138beda62c9bd8eb5a1))
- **cli:** set up MCP in non-interactive init outside CI ([#2236](https://github.com/sanity-io/cli/pull/2236)) ([c8b4d8b](https://github.com/sanity-io/cli/commit/c8b4d8ba3b637e00a94a372ac469b910e4597adc))
- Let init set up a Studio without an account. ([#2530](https://github.com/sanity-io/cli/pull/2530)) ([2a7e396](https://github.com/sanity-io/cli/commit/2a7e39640d1602d23233b90c4404a719271f0df3))
- **init:** support next.js scaffolding and agent setup for temporary projects ([#2558](https://github.com/sanity-io/cli/pull/2558)) ([c4a16e8](https://github.com/sanity-io/cli/commit/c4a16e8786eec5cc87cf2f66cba46155ecc47aae))
- **cli:** set up MCP in `sanity new` outside CI ([#2567](https://github.com/sanity-io/cli/pull/2567)) ([9869b69](https://github.com/sanity-io/cli/commit/9869b697cc29e1eea535bae1ac187943108a6c2a))
- **cli:** support blueprints mode for dataset embeddings ([#2574](https://github.com/sanity-io/cli/pull/2574)) ([702ab73](https://github.com/sanity-io/cli/commit/702ab734a6b1801989abbb57abcf0234cdbdf80b))
- `sanity dev`, `sanity build` and `sanity preview` now resolve `@sanity/blueprints/discovery` lookups from the deployed Stack for a studio that its blueprint declares with `defineStudio`. Such a studio no longer needs a `sanity.cli.ts`. ([#2575](https://github.com/sanity-io/cli/pull/2575)) ([cb5cd71](https://github.com/sanity-io/cli/commit/cb5cd7165136d974481ee1acf38d38c9e789c01e))
- **cli:** Use `sanity migrations create <title> --yes` to create a starter migration without prompts. ([#2592](https://github.com/sanity-io/cli/pull/2592)) ([f40a029](https://github.com/sanity-io/cli/commit/f40a0299a4a4a16b2ca9fac112ed624c8ee74887))
- **cli:** guard token rotation in blueprint mode ([#2594](https://github.com/sanity-io/cli/pull/2594)) ([c33f751](https://github.com/sanity-io/cli/commit/c33f751ae70461146476b8a923295a7b93a6e1d2))
- **cli:** `media pull-aspects` and `media prune-aspect-data` accept `--organization`, which is required when the linked Blueprint Stack and Media Library config target different organizations. ([#2595](https://github.com/sanity-io/cli/pull/2595)) ([8fcf6ac](https://github.com/sanity-io/cli/commit/8fcf6acb0f5b1af784c7d6516d4538620f6d2e9d))
- **cli:** `sanity graphql deploy` uses the linked Stack's project and dataset in Blueprint mode. Pass `--yes` to confirm target or flag overrides for multiple APIs in unattended runs. ([#2597](https://github.com/sanity-io/cli/pull/2597)) ([0172315](https://github.com/sanity-io/cli/commit/017231535cf90a4e208b1dd29cc00def9be307b2))
- **cli:** print dashboard links without opening a browser ([#2599](https://github.com/sanity-io/cli/pull/2599)) ([16ab33e](https://github.com/sanity-io/cli/commit/16ab33ec8f0748c25e576825f334fc209465848e))
- **cli:** List and delete stored schemas in the dataset linked to a Blueprint Stack. ([#2620](https://github.com/sanity-io/cli/pull/2620)) ([cb623aa](https://github.com/sanity-io/cli/commit/cb623aa251edbe15f4131856f09b59e148bc1fcb))
- **cli:** apply the blueprint's defineStudio settings in sanity dev, build and preview ([#2628](https://github.com/sanity-io/cli/pull/2628)) ([784cc87](https://github.com/sanity-io/cli/commit/784cc87f7e3b273e1c54de6d337660a7b707c909))
- **cli:** support project and dataset environment overrides ([#2641](https://github.com/sanity-io/cli/pull/2641)) ([de62591](https://github.com/sanity-io/cli/commit/de625917da771ba6bae7b5074638d0a0fd440aaa))
- **cli:** support description and createdBy in tokens commands ([#2644](https://github.com/sanity-io/cli/pull/2644)) ([a60364b](https://github.com/sanity-io/cli/commit/a60364bdcd0e11e0b8a5af5b8520b727ce85246a))

### Bug Fixes

- **cli:** infer project targets from deployed stack resources ([#2642](https://github.com/sanity-io/cli/pull/2642)) ([db2fac2](https://github.com/sanity-io/cli/commit/db2fac24921e4a55187b931357044234b4d39f16))
- **cli:** honor Blueprint mode during hosted invocations ([#2631](https://github.com/sanity-io/cli/pull/2631)) ([30b6a99](https://github.com/sanity-io/cli/commit/30b6a9911e8264775b73c8d6a89b71deabe7a5ab))
- **cli:** recover from Blueprint Stack lookup failures ([#2640](https://github.com/sanity-io/cli/pull/2640)) ([2c92d76](https://github.com/sanity-io/cli/commit/2c92d76e50db6ed3aaf56bf2711e588b0cc42da0))
- **cli:** resolve blueprint bindings in scripts run with sanity exec ([#2653](https://github.com/sanity-io/cli/pull/2653)) ([3c212d0](https://github.com/sanity-io/cli/commit/3c212d05b1516056c846ed5676dffbc6886da7cd))
- **cli:** use the studio stack link in sanity exec ([#2657](https://github.com/sanity-io/cli/pull/2657)) ([92d8351](https://github.com/sanity-io/cli/commit/92d835149e8808634be0c25525b3774c1c14d1d9))
- **cli-core:** resolve the nearest project root so nested apps aren't built as an ancestor Studio ([#2568](https://github.com/sanity-io/cli/pull/2568)) ([ee64c6b](https://github.com/sanity-io/cli/commit/ee64c6b884e7c679e4ffe3bd5229d340848f29e0))
- **cli:** resolve bindings for manifests in declared studios ([#2651](https://github.com/sanity-io/cli/pull/2651)) ([2e1755e](https://github.com/sanity-io/cli/commit/2e1755e08d466d3a4995948cd646e29cc6c2181b))
- **cli-core:** resolve the nearest project root so nested apps aren't built as an ancestor Studio ([#2568](https://github.com/sanity-io/cli/pull/2568)) ([ee64c6b](https://github.com/sanity-io/cli/commit/ee64c6b884e7c679e4ffe3bd5229d340848f29e0))
- **cli:** resolve nested projects consistently across commands ([#2570](https://github.com/sanity-io/cli/pull/2570)) ([8c8f853](https://github.com/sanity-io/cli/commit/8c8f853098d4180dc6931f099a094882f496c8b9))
- **deps:** update dependency skills to ^1.11.0 ([#2632](https://github.com/sanity-io/cli/pull/2632)) ([126f5c2](https://github.com/sanity-io/cli/commit/126f5c299666854d66926b56bd92cdf8c18e26c8))
- **cli:** harden studio blueprint binding commands ([#2658](https://github.com/sanity-io/cli/pull/2658)) ([a358321](https://github.com/sanity-io/cli/commit/a358321f52ead3055b4eb69460cf80f4c507d80e))
- **cli:** use studio project defaults when cli config is missing ([#2652](https://github.com/sanity-io/cli/pull/2652)) ([1684b91](https://github.com/sanity-io/cli/commit/1684b914234af854fa4b13bdd183451c219e2805))
- **cli:** improve Studio v7 migration checks ([#2576](https://github.com/sanity-io/cli/pull/2576)) ([9542fa7](https://github.com/sanity-io/cli/commit/9542fa74054da61685d2102c0eed743a466d62e2))
- **cli:** resolve targets in unlinked Blueprints ([#2643](https://github.com/sanity-io/cli/pull/2643)) ([43e8a50](https://github.com/sanity-io/cli/commit/43e8a50c3f5ec8cbb863ed6bbe9fba0f47abd946))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.20.0
    - @sanity/workbench-cli bumped to 2.25.0
    - @sanity/cli-build bumped to 7.8.0

## 8.42.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.41.0...cli-v8.42.0)

_2026-12-15_

### Features

- **tokens:** ask before a viewer token can read drafts, and warn when no role is given (SAGE-2462) ([#2517](https://github.com/sanity-io/cli/pull/2517)) ([a055590](https://github.com/sanity-io/cli/commit/a055590aff1765b117ff605d1d810bfe187d97fd))
- **cli:** support blueprints targeting in graphql undeploy ([#2526](https://github.com/sanity-io/cli/pull/2526)) ([8e98b3e](https://github.com/sanity-io/cli/commit/8e98b3e4d9439d74e705666dff575c938284e7ae))
- **cli:** support blueprints targeting in documents validate ([#2528](https://github.com/sanity-io/cli/pull/2528)) ([fae0a69](https://github.com/sanity-io/cli/commit/fae0a69a1a12ebe4518af5d15021f4a37ffe43c2))
- **cli:** support blueprints targeting in context list ([#2539](https://github.com/sanity-io/cli/pull/2539)) ([92598b1](https://github.com/sanity-io/cli/commit/92598b1182e899fabfb9d189c4c3f1a736aebaa9))
- **cli:** support blueprints targeting in context query ([#2541](https://github.com/sanity-io/cli/pull/2541)) ([e7c2388](https://github.com/sanity-io/cli/commit/e7c2388c829006a808224afde54f5c6b16df35ff))
- **cli:** migrate panel views to plain exports ([#2551](https://github.com/sanity-io/cli/pull/2551)) ([728e891](https://github.com/sanity-io/cli/commit/728e891352cf690c6c4efd09d73c601e88c8d626))

### Bug Fixes

- **init:** start new projects on Sanity Studio v7 on every init path ([#2550](https://github.com/sanity-io/cli/pull/2550)) ([6b640ef](https://github.com/sanity-io/cli/commit/6b640efb905a3bc8feb41e6a6310b63c5caa84bd))

  Running init inside a Next.js app now installs `sanity` and `@sanity/vision` 7 instead of 5, and raises `react` and `react-dom` to 19.3.1, the version Studio v7 needs, when the app is on an older React 19. `next-sanity` now installs in the same step as `sanity`, so an app already on an older `next-sanity` is upgraded instead of failing, and the yarn install no longer fails, or loosens the app's existing ranges, while adding `next-sanity`'s peer dependencies. The `media-library-config` template starts on `sanity` 7. The Shopify and Page Builder templates now use plugin versions that support Studio v7, so installing them with npm no longer fails with a peer dependency conflict.

- **deps:** update dependency @vercel/frameworks to v3.35.2 ([#2203](https://github.com/sanity-io/cli/pull/2203)) ([0d67707](https://github.com/sanity-io/cli/commit/0d67707f3fafc83ba4e18ccb3eeb4cfc7b5cb069))
- **deps:** update dependency string-argv to ^0.4.0 ([#2220](https://github.com/sanity-io/cli/pull/2220)) ([d702995](https://github.com/sanity-io/cli/commit/d7029954a9e190a5725c145af172a74a925cc8d3))
- **cli:** direct undeploy to the blueprint workflow in blueprints mode ([#2521](https://github.com/sanity-io/cli/pull/2521)) ([92f53d4](https://github.com/sanity-io/cli/commit/92f53d4eca781ae46b742ebc16df4e4618195e61))
- **cli:** direct deploy to the blueprint workflow in blueprints mode ([#2522](https://github.com/sanity-io/cli/pull/2522)) ([567e3e1](https://github.com/sanity-io/cli/commit/567e3e1377b5821d79fe41d124607618072ae342))
- **cli:** guard context create in blueprints mode ([#2540](https://github.com/sanity-io/cli/pull/2540)) ([22e68b7](https://github.com/sanity-io/cli/commit/22e68b784f49d16c140c01199798432809ed4898))
- **deps:** update dependency chokidar to v6 ([#2544](https://github.com/sanity-io/cli/pull/2544)) ([fbab658](https://github.com/sanity-io/cli/commit/fbab65822af2c70f9e7c8da0fadb92617111de63))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.24.1
    - @sanity/cli-build bumped to 7.7.5
    - @sanity/cli-core bumped to 3.19.1

## 8.41.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.40.1...cli-v8.41.0)

_2026-12-11_

### Features

- Add `--json` output to `sanity dev` ([#2387](https://github.com/sanity-io/cli/pull/2387)) ([a199113](https://github.com/sanity-io/cli/commit/a199113c55d39606e95725aa2fa3b38108d6d608))
- **cli:** read applications from the applications API ([#2411](https://github.com/sanity-io/cli/pull/2411)) ([dfcaef0](https://github.com/sanity-io/cli/commit/dfcaef09637bb5e926b1bd271856e4bc2a2a1d92))
- **cli:** support blueprints targeting in backups list ([#2475](https://github.com/sanity-io/cli/pull/2475)) ([fa1b6f9](https://github.com/sanity-io/cli/commit/fa1b6f9d0b88de9a4a26503730f476e73d784f42))
- **cli:** support blueprints targeting in backups enable ([#2476](https://github.com/sanity-io/cli/pull/2476)) ([48b3d28](https://github.com/sanity-io/cli/commit/48b3d2877f73d707ebcd00d69250c6d68ffaee13))
- **cli:** support blueprints targeting in backups disable ([#2478](https://github.com/sanity-io/cli/pull/2478)) ([349c4fd](https://github.com/sanity-io/cli/commit/349c4fd87a5bbba3eeb0313aa9f5361dda46204f))
- **cli:** support blueprints targeting in backups download ([#2479](https://github.com/sanity-io/cli/pull/2479)) ([b84b1b9](https://github.com/sanity-io/cli/commit/b84b1b94c6c6ee3355beb675be399d5421d96f0a))
- **cli:** tell developers a legacy app can be upgraded ([#2489](https://github.com/sanity-io/cli/pull/2489)) ([b207585](https://github.com/sanity-io/cli/commit/b2075851a72df793ce0072255554dd3ef3fbfdc1))
- **cli:** support blueprints targeting in dataset alias create ([#2491](https://github.com/sanity-io/cli/pull/2491)) ([6f4f179](https://github.com/sanity-io/cli/commit/6f4f1794d6f5e911930a0a46fb8c177e4f41a24c))
- **cli:** support blueprints targeting in dataset alias delete ([#2492](https://github.com/sanity-io/cli/pull/2492)) ([3cc6003](https://github.com/sanity-io/cli/commit/3cc60033069f6b7e0b53135e7f2ffb5bf7759b2e))
- **cli:** support blueprints targeting in dataset alias unlink ([#2493](https://github.com/sanity-io/cli/pull/2493)) ([8c201b3](https://github.com/sanity-io/cli/commit/8c201b39478193cf742e395c1dd21db47931386a))
- **cli:** support blueprints targeting in dataset alias link ([#2494](https://github.com/sanity-io/cli/pull/2494)) ([60e3fa5](https://github.com/sanity-io/cli/commit/60e3fa543392c5ab0e5243cb445b9ffe90cf2950))
- **cli:** support blueprints targeting in tokens list ([#2497](https://github.com/sanity-io/cli/pull/2497)) ([ad338fd](https://github.com/sanity-io/cli/commit/ad338fde57d99d981b07ccd92c0e6dc206958f0f))
- **cli:** support blueprints targeting in users invite ([#2499](https://github.com/sanity-io/cli/pull/2499)) ([3103148](https://github.com/sanity-io/cli/commit/3103148c5807720dc3937e500e51204cff8762db))
- **cli:** support blueprints targeting in media import ([#2500](https://github.com/sanity-io/cli/pull/2500)) ([3c65a3c](https://github.com/sanity-io/cli/commit/3c65a3ca7913c89c8b8501e4cb1c9096da0a38f7))
- **cli:** support blueprints targeting in media export ([#2503](https://github.com/sanity-io/cli/pull/2503)) ([e88afd2](https://github.com/sanity-io/cli/commit/e88afd2174bd766bf58446d2714d808f4f9f2aa0))
- **cli:** support blueprints targeting in manage ([#2504](https://github.com/sanity-io/cli/pull/2504)) ([3b13c15](https://github.com/sanity-io/cli/commit/3b13c15e3f6bb718f0c382a526fdd516947cd878))
- **cli:** show the blueprint stack link in debug ([#2505](https://github.com/sanity-io/cli/pull/2505)) ([958eb41](https://github.com/sanity-io/cli/commit/958eb416f684e9b7e9f6c898216b716158c8c05d))
- **cli:** support blueprints targeting in context mcp get ([#2507](https://github.com/sanity-io/cli/pull/2507)) ([0d78a29](https://github.com/sanity-io/cli/commit/0d78a29d46ca2ca25b187c8a5efc388de936239a))
- **cli:** support blueprints targeting in context mcp status ([#2508](https://github.com/sanity-io/cli/pull/2508)) ([a572a9a](https://github.com/sanity-io/cli/commit/a572a9a1c76301f9e98afa896fd02e552ff99a6b))
- **cli:** support blueprints targeting in context mcp delete ([#2510](https://github.com/sanity-io/cli/pull/2510)) ([5c7f6d2](https://github.com/sanity-io/cli/commit/5c7f6d2f8505e9e024a6699d28c5fd6b79e3b573))
- **cli:** support blueprints targeting in context mcp update ([#2512](https://github.com/sanity-io/cli/pull/2512)) ([6eade49](https://github.com/sanity-io/cli/commit/6eade49efcb8fa232e3178e1a645836f7ee4d8a8))
- **cli:** support blueprints targeting in media aspect deployment ([#2519](https://github.com/sanity-io/cli/pull/2519)) ([15b253d](https://github.com/sanity-io/cli/commit/15b253d5323eb4ede80f85ae73a888346f24cc15))
- **cli:** support blueprints targeting in context mcp initial-context ([#2520](https://github.com/sanity-io/cli/pull/2520)) ([130e41b](https://github.com/sanity-io/cli/commit/130e41b21addf8b0a4b7ccc7eda0e6fe0884a29f))
- **cli:** support blueprints targeting in context mcp list ([#2524](https://github.com/sanity-io/cli/pull/2524)) ([8fe00a2](https://github.com/sanity-io/cli/commit/8fe00a2f6b674d962592bb89b57f38a710a4b37b))
- **cli:** support blueprints targeting in media aspect deletion ([#2525](https://github.com/sanity-io/cli/pull/2525)) ([3f706b4](https://github.com/sanity-io/cli/commit/3f706b4b7352bc9e8b3172a10e79055a6454bd7c))
- **cli:** support blueprints targeting in migrations run ([#2527](https://github.com/sanity-io/cli/pull/2527)) ([8d2e32d](https://github.com/sanity-io/cli/commit/8d2e32dea7c207d186d8e3802d668d5bfaa2e119))
- enable blueprints mode via an environment variable ([#2531](https://github.com/sanity-io/cli/pull/2531)) ([74827d4](https://github.com/sanity-io/cli/commit/74827d4dd79dcff6195f6136dbc380204a3932d8))

### Bug Fixes

- **cli:** block direct project creation in blueprints mode ([#2490](https://github.com/sanity-io/cli/pull/2490)) ([60780d3](https://github.com/sanity-io/cli/commit/60780d3b7393cec4a13060e8899ab53081bf5c0e))
- **cli:** stop printing SANITY_AUTH_TOKEN in sanity dev output ([#2496](https://github.com/sanity-io/cli/pull/2496)) ([b212f23](https://github.com/sanity-io/cli/commit/b212f236a03f2d067dfce8cc87f1ad13c3b6c34f))
- **cli:** guard webhook creation in blueprints mode ([#2498](https://github.com/sanity-io/cli/pull/2498)) ([040cea8](https://github.com/sanity-io/cli/commit/040cea8736ef699bb780aa8810679e74430181fb))
- **cli:** explain unclaimed-project 403 on asset uploads ([#2501](https://github.com/sanity-io/cli/pull/2501)) ([67110a9](https://github.com/sanity-io/cli/commit/67110a970fe192b1da3fe0c4adbfd296d5ce914d))
- **cli:** use active API host in sanity new instructions output ([#2502](https://github.com/sanity-io/cli/pull/2502)) ([f0331e2](https://github.com/sanity-io/cli/commit/f0331e2598a1e398c672ff3d26d1869f3fce973e))
- **cli:** guard context mcp creation in blueprints mode ([#2511](https://github.com/sanity-io/cli/pull/2511)) ([98b3687](https://github.com/sanity-io/cli/commit/98b3687fa79ecbb1d33e5f6c3f1a75b15fe99db6))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 7.7.4
    - @sanity/workbench-cli bumped to 2.24.0

## 8.40.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.40.0...cli-v8.40.1)

_2026-12-08_

### Bug Fixes

- **deps:** allow v7 of @sanity/types, @sanity/schema, @sanity/util and @sanity/validation ([#2482](https://github.com/sanity-io/cli/pull/2482)) ([477dd8d](https://github.com/sanity-io/cli/commit/477dd8d3ee44efbe56847ac017d5585e609c1158))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 7.7.3
    - @sanity/workbench-cli bumped to 2.23.1

## 8.40.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.39.1...cli-v8.40.0)

_2026-12-08_

### Features

- **codemod:** stop negated .gitignore patterns from excluding every file ([#2398](https://github.com/sanity-io/cli/pull/2398)) ([747451a](https://github.com/sanity-io/cli/commit/747451a5e069bc3d43f47c0c2ca6dceeaa00db9e))
- **cli:** store aspect validation rules on media library config deploy ([#2343](https://github.com/sanity-io/cli/pull/2343)) ([881c843](https://github.com/sanity-io/cli/commit/881c843a19dd996da41d55c8632c6e96ccaf7750))
- **codemod:** studio v7 migration engine ([#2399](https://github.com/sanity-io/cli/pull/2399)) ([758fe40](https://github.com/sanity-io/cli/commit/758fe407a6d1e1028855c53b2b45543d4909d345))
- **codemod:** studio-v7 codemod generator and codemod ([#2400](https://github.com/sanity-io/cli/pull/2400)) ([29e2634](https://github.com/sanity-io/cli/commit/29e26340c239ef8d9ef4567743b67e98d57015dc))

### Bug Fixes

- **new:** mint unclaimed projects on the v2026-12-01 provisioning API ([#2434](https://github.com/sanity-io/cli/pull/2434)) ([125a398](https://github.com/sanity-io/cli/commit/125a398e9b4b9c5056d60bb8bf2a8df43fb36206))
- **codemod:** install the released studio v7 instead of its prerelease ([#2450](https://github.com/sanity-io/cli/pull/2450)) ([adeddc0](https://github.com/sanity-io/cli/commit/adeddc0004c1299a905d0fb543eb2d7f7147d96d))

## 8.39.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.39.0...cli-v8.39.1)

_2026-12-04_

### Bug Fixes

- **cli:** wire the hidden blueprints mode flags ([#2379](https://github.com/sanity-io/cli/pull/2379)) ([952258b](https://github.com/sanity-io/cli/commit/952258b48fbd72e818b040f1045bddac0303e2b2))
- **graphql:** undeploy the named API for workspaces with extra sources ([#2392](https://github.com/sanity-io/cli/pull/2392)) ([dbad918](https://github.com/sanity-io/cli/commit/dbad918d04368459ad26718e800678d1bd59bfb7))

## 8.39.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.38.2...cli-v8.39.0)

_2026-12-04_

### Features

- **cli:** confirm replacing apps without defineApplication ([#2324](https://github.com/sanity-io/cli/pull/2324)) ([5a6059d](https://github.com/sanity-io/cli/commit/5a6059d60ef3b031ca1d8c15651259ac5b192544))
- Keep the project access token out of `sanity new` output. ([#2380](https://github.com/sanity-io/cli/pull/2380)) ([68474cd](https://github.com/sanity-io/cli/commit/68474cd75ec461018a6d0ff6901f917b28abb0db))

### Bug Fixes

- **graphql:** deprecate the source option for GraphQL APIs ([#2391](https://github.com/sanity-io/cli/pull/2391)) ([7b3e2f3](https://github.com/sanity-io/cli/commit/7b3e2f35be08351b5c54c1c2ec36375fcec99b66))
- read studio workspaces directly instead of their sources ([#2390](https://github.com/sanity-io/cli/pull/2390)) ([2fc7b2b](https://github.com/sanity-io/cli/commit/2fc7b2b34ea7eeb5f323f50e64a64e705a7b584b))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.19.0
    - @sanity/workbench-cli bumped to 2.23.0

## 8.38.2

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.38.1...cli-v8.38.2)

_2026-12-04_

### Bug Fixes

- add changeset for the CDN stylesheet version fix ([#2385](https://github.com/sanity-io/cli/pull/2385)) ([8ec9aaf](https://github.com/sanity-io/cli/commit/8ec9aaf27f5ea650d7eb438a9ac32497094ae997))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 7.7.1

## 8.38.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.38.0...cli-v8.38.1)

_2026-12-03_

### Bug Fixes

- **cli:** use robot role for unclaimed status and show 410 message ([#2368](https://github.com/sanity-io/cli/pull/2368)) ([026345a](https://github.com/sanity-io/cli/commit/026345ae4222589cbbba57aef42789f1cd412e5b))
- **deps:** upgrade tar to v8 ([#2367](https://github.com/sanity-io/cli/pull/2367)) ([8db3b3f](https://github.com/sanity-io/cli/commit/8db3b3fb33983d0ddfb2ea842f26607205214746))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.22.2

## 8.38.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.37.2...cli-v8.38.0)

_2026-12-03_

### Features

- **build:** target the browsers that sanity v7 declares for studio v7 builds ([#2361](https://github.com/sanity-io/cli/pull/2361)) ([ca78733](https://github.com/sanity-io/cli/commit/ca787335dfdbb13f7471fab15510304375fa6c91))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 7.7.0

## 8.37.2

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.37.1...cli-v8.37.2)

_2026-12-03_

### Bug Fixes

- **deps:** update sanity-tooling ([#2349](https://github.com/sanity-io/cli/pull/2349)) ([e56b023](https://github.com/sanity-io/cli/commit/e56b0234233147154412cd6de7beb285e8c2a76d))
- **deps:** update dependency skills to ^1.9.1 ([#2351](https://github.com/sanity-io/cli/pull/2351)) ([851d4e6](https://github.com/sanity-io/cli/commit/851d4e61b985e6e1741058b7b5eb0cc6c4772a90))
- **deps:** update dependency @sanity/id-utils to v2 ([#2354](https://github.com/sanity-io/cli/pull/2354)) ([074fe68](https://github.com/sanity-io/cli/commit/074fe6885a0e468820fcdc45b8c8d4acf61c36e9))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 7.6.1
    - @sanity/workbench-cli bumped to 2.22.1

## 8.37.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.37.0...cli-v8.37.1)

_2026-12-01_

### Bug Fixes

- **create-sanity:** record blueprint setup outcomes ([#2290](https://github.com/sanity-io/cli/pull/2290)) ([5054677](https://github.com/sanity-io/cli/commit/5054677020f4f711c9c0cbf9c0e5eb7a0afcb694))
- **doctor:** detect Sanity projects by config and Blueprint files ([#2333](https://github.com/sanity-io/cli/pull/2333)) ([e5b5e1f](https://github.com/sanity-io/cli/commit/e5b5e1f36a3becbeedc2640d27da985c05086c8a))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-setup bumped to 0.1.2

## 8.37.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.36.0...cli-v8.37.0)

_2026-11-30_

### Features

- **workbench-cli:** show app details on undeploy ([#2316](https://github.com/sanity-io/cli/pull/2316)) ([60bf9ee](https://github.com/sanity-io/cli/commit/60bf9ee90a5c693b8a30a968ef4985a6e709438c))
- **workbench-cli:** show app details on build ([#2318](https://github.com/sanity-io/cli/pull/2318)) ([a528a70](https://github.com/sanity-io/cli/commit/a528a70ce304b2b1d225076985379d60ea15cc72))
- **workbench-cli:** report deploy details in json ([#2320](https://github.com/sanity-io/cli/pull/2320)) ([8e7df5d](https://github.com/sanity-io/cli/commit/8e7df5d25ab28e55953079247cb111a7f8108b18))
- **workbench-cli:** print Dashboard links on the organization's slug host ([#2315](https://github.com/sanity-io/cli/pull/2315)) ([25508e1](https://github.com/sanity-io/cli/commit/25508e1f21914efc4eaeb85bf85c99834b7ada2f))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.18.0
    - @sanity/workbench-cli bumped to 2.22.0

## 8.36.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.35.0...cli-v8.36.0)

_2026-11-27_

### Features

- **workbench-cli:** define and develop dashboard configurations ([#2261](https://github.com/sanity-io/cli/pull/2261)) ([2109715](https://github.com/sanity-io/cli/commit/2109715b8b9dc9059a0a0886beb5f8c2654605d3))
- **cli:** build and preview dashboard configurations ([#2262](https://github.com/sanity-io/cli/pull/2262)) ([60dafb5](https://github.com/sanity-io/cli/commit/60dafb5b385c3f804ef197701a4879514448985b))
- **cli:** deploy and undeploy dashboard configurations ([#2263](https://github.com/sanity-io/cli/pull/2263)) ([23207ff](https://github.com/sanity-io/cli/commit/23207ff32fd6277ebad5f13706439dc64d245c4b))
- **cli:** summarize media library config deploys like apps ([#2284](https://github.com/sanity-io/cli/pull/2284)) ([563974b](https://github.com/sanity-io/cli/commit/563974bc42a7ed19c7751c99812a501b2e2ed6b6))
- **cli-build:** let installed sanity raise react and styled-components minimums ([#2297](https://github.com/sanity-io/cli/pull/2297)) ([8ef0d95](https://github.com/sanity-io/cli/commit/8ef0d95de31faf38552a4e0c3fc99dafeaed35f2))
- **workbench-cli:** make title optional in defineApplication ([#2287](https://github.com/sanity-io/cli/pull/2287)) ([4356d8e](https://github.com/sanity-io/cli/commit/4356d8e77da6ce4962ffe2243e756fd8be34980e))
- **cli-core:** load studio schema and manifest helpers through sanity/cli getStudioCliTooling ([#2313](https://github.com/sanity-io/cli/pull/2313)) ([613ec7b](https://github.com/sanity-io/cli/commit/613ec7b3b8e705ab2ab01b6f4b7166248bb205f3))

### Bug Fixes

- **deps:** update sanity-tooling ([#2293](https://github.com/sanity-io/cli/pull/2293)) ([75b6d98](https://github.com/sanity-io/cli/commit/75b6d987da919228a7a0913d60e0daee3f3c8fc0))
- **deps:** update dependency tar-stream to ^3.3.0 ([#2305](https://github.com/sanity-io/cli/pull/2305)) ([083e4d9](https://github.com/sanity-io/cli/commit/083e4d9bcf2963e1bca430e16060b44c739e40f5))
- **build:** preconnect to the project API host in the studio document ([#2299](https://github.com/sanity-io/cli/pull/2299)) ([c39ea2c](https://github.com/sanity-io/cli/commit/c39ea2cb0904078ee79347d6316843c4d11f707c))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.21.0
    - @sanity/cli-build bumped to 7.6.0
    - @sanity/cli-core bumped to 3.17.0
    - @sanity/cli-setup bumped to 0.1.1

## 8.35.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.34.0...cli-v8.35.0)

_2026-11-24_

### Features

- **workbench-cli:** set icons on window and panel views ([#2271](https://github.com/sanity-io/cli/pull/2271)) ([ec53cc4](https://github.com/sanity-io/cli/commit/ec53cc44509800cdf1b380f9e2e8eb57727ebdfd))
- **workbench-cli:** rename view and web worker authoring types ([#2272](https://github.com/sanity-io/cli/pull/2272)) ([ab402ae](https://github.com/sanity-io/cli/commit/ab402ae03feab866e1d4f595825f50b431e470c4))

### Bug Fixes

- **graphql:** support studios with content releases ([#2277](https://github.com/sanity-io/cli/pull/2277)) ([d29837d](https://github.com/sanity-io/cli/commit/d29837d86e3493aa1e5feaaaae37198534955a87))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.20.0

## 8.34.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.33.0...cli-v8.34.0)

_2026-11-24_

### Features

- **mcp:** add Pi v1 support to MCP and skills setup ([#2269](https://github.com/sanity-io/cli/pull/2269)) ([91d8658](https://github.com/sanity-io/cli/commit/91d86582841726a530215ae010f8134ffe0a32fb))
- **cli:** migrate dashboard views to plain exports ([#2182](https://github.com/sanity-io/cli/pull/2182)) ([f5e0b75](https://github.com/sanity-io/cli/commit/f5e0b758d71fb5931789388cd67bf0956963ac2d))
- **projects:** set a project's logo with sanity projects create ([#2259](https://github.com/sanity-io/cli/pull/2259)) ([1f35dd5](https://github.com/sanity-io/cli/commit/1f35dd57f00b3b77fc6e8b9499cf032c29a2ea58))

### Bug Fixes

- **cli:** explain how to drop the ignored dashboard flag ([#2265](https://github.com/sanity-io/cli/pull/2265)) ([d9ba701](https://github.com/sanity-io/cli/commit/d9ba7014389a60d8511b35b12d15ed642803080b))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 7.5.1
    - @sanity/workbench-cli bumped to 2.19.1

## 8.33.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.32.1...cli-v8.33.0)

_2026-11-20_

### Features

- **cli:** add an agent setup map to template AGENTS.md ([#2237](https://github.com/sanity-io/cli/pull/2237)) ([f4de245](https://github.com/sanity-io/cli/commit/f4de245984545058439fdbb1b3c898e2ee0dd1bf))
- use any image as app.icon in sanity.cli.ts ([#2252](https://github.com/sanity-io/cli/pull/2252)) ([d888323](https://github.com/sanity-io/cli/commit/d88832341bedb1ad198b57026039d28fdb2037ce))

### Bug Fixes

- **deps:** update dependency skills to ^1.9.0 ([#2245](https://github.com/sanity-io/cli/pull/2245)) ([9c3119d](https://github.com/sanity-io/cli/commit/9c3119d835de5b819f9cb5139a99c020514d3499))
- **deps:** update dependency valibot to ^1.5.0 ([#2246](https://github.com/sanity-io/cli/pull/2246)) ([8ee45de](https://github.com/sanity-io/cli/commit/8ee45de0874ec2cb1fb3825c398ab9b5fcdd54f6))
- **deps:** update sanity-tooling ([#2247](https://github.com/sanity-io/cli/pull/2247)) ([181ee1e](https://github.com/sanity-io/cli/commit/181ee1ee4ed4ac03d6f96fce36ab27c1491b2af0))
- **cli-core:** add readImageFile for image uploads ([#2251](https://github.com/sanity-io/cli/pull/2251)) ([4cd18e4](https://github.com/sanity-io/cli/commit/4cd18e4e10c050379f110ad5d779744a3ccc05cb))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.16.0
    - @sanity/cli-build bumped to 7.5.0
    - @sanity/workbench-cli bumped to 2.19.0

## 8.32.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.32.0...cli-v8.32.1)

_2026-11-20_

### Bug Fixes

- **deps:** use typegen type fixes from @sanity/codegen 8.3.2 and groq-js 2.0.3 ([#2234](https://github.com/sanity-io/cli/pull/2234)) ([ba74c13](https://github.com/sanity-io/cli/commit/ba74c13e36beb0dddd318f39f841dae07e2c7999))

  `select()` at the query root is typed, and `select()` with no fallback is nullable.

## 8.32.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.31.0...cli-v8.32.0)

_2026-11-19_

### Features

- **cli-build:** add generate schema event listeners ([#2210](https://github.com/sanity-io/cli/pull/2210)) ([ab6d722](https://github.com/sanity-io/cli/commit/ab6d722db87a05991c9102d4e180ddf148e24e8e))
- **organizations:** set an organization's logo from the CLI ([#2227](https://github.com/sanity-io/cli/pull/2227)) ([230b7b1](https://github.com/sanity-io/cli/commit/230b7b12b63587e08fb60984ab4c66efdfbdc279))

### Bug Fixes

- **deps:** update dependency skills to ^1.8.1 ([#2214](https://github.com/sanity-io/cli/pull/2214)) ([3750973](https://github.com/sanity-io/cli/commit/375097389401a99cbe805701ff6cc668fba18b96))
- **deps:** update dependency smol-toml to ^1.9.1 ([#2219](https://github.com/sanity-io/cli/pull/2219)) ([f7b7de8](https://github.com/sanity-io/cli/commit/f7b7de80724c8fa164fb60ca4b5cd3321adb0371))
- **deps:** update sanity-tooling ([#2221](https://github.com/sanity-io/cli/pull/2221)) ([ff30dc4](https://github.com/sanity-io/cli/commit/ff30dc4d75c0ca6661a970feea632cce6254980e))
- **documents:** skip managed documents in file validation ([#2209](https://github.com/sanity-io/cli/pull/2209)) ([314880e](https://github.com/sanity-io/cli/commit/314880e4b5dfafb4e5244c897e2a052d3396848c))
- **workflows:** add `sanity workflows whoami` and `sanity workflows codemod packages` ([#2147](https://github.com/sanity-io/cli/pull/2147)) ([6c4a8b7](https://github.com/sanity-io/cli/commit/6c4a8b726efa00a8e2b88e911c420b37682b7d09))

  `sanity workflows whoami` shows the user ID Workflows records for your login, for use in user assignee fields. `sanity workflows codemod packages` moves a project's imports and dependencies from the retired Workflows packages to `@sanity/workflows`, `@sanity/workflows-ui`, `@sanity/workflows-cli` and `@sanity/workflows-test`.

- **workflows:** add `--release-resource`, `--workflow-resource` and `--verbose` flags ([#2147](https://github.com/sanity-io/cli/pull/2147)) ([6c4a8b7](https://github.com/sanity-io/cli/commit/6c4a8b726efa00a8e2b88e911c420b37682b7d09))

  `sanity workflows start` accepts `--release-resource`. The `sanity workflows` commands that read or write a workflow store accept `--workflow-resource`. `sanity workflows blueprints generate` accepts `--verbose`.

- **workflows:** remove `sanity workflows set-stage` ([#2147](https://github.com/sanity-io/cli/pull/2147)) ([6c4a8b7](https://github.com/sanity-io/cli/commit/6c4a8b726efa00a8e2b88e911c420b37682b7d09))

  `sanity workflows set-stage` is removed. Workflow instances move between stages through their actions.

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 7.4.0

## 8.31.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.30.0...cli-v8.31.0)

_2026-11-17_

### Features

- **workbench-cli:** show app details on dev ([#2149](https://github.com/sanity-io/cli/pull/2149)) ([d96fbe4](https://github.com/sanity-io/cli/commit/d96fbe4d938ec2985b14097adf6661b36ea2ed0b))
- **workbench-cli:** show app details on deploy ([#2150](https://github.com/sanity-io/cli/pull/2150)) ([efa968e](https://github.com/sanity-io/cli/commit/efa968ecbe609e9d61fe8d00e053da940fbc702d))

### Bug Fixes

- **cli-build:** replace sanity schema upload with @sanity/schema ([#2207](https://github.com/sanity-io/cli/pull/2207)) ([d02ec30](https://github.com/sanity-io/cli/commit/d02ec30685285f52372ca86d8add28a17d11e35b))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 7.3.0
    - @sanity/workbench-cli bumped to 2.18.0

## 8.30.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.29.0...cli-v8.30.0)

_2026-11-17_

### Features

- **mcp:** use OAuth for every agent in `sanity mcp configure` ([#2185](https://github.com/sanity-io/cli/pull/2185)) ([63be160](https://github.com/sanity-io/cli/commit/63be160c85d3a743d8ca7d41da61f14ab1618836))

  `sanity mcp configure` and `sanity init` no longer save a login token in your agent's MCP config. Every supported agent now signs in to the Sanity MCP server itself, using OAuth, the first time it connects. If an agent's Sanity MCP config contains a token, `sanity mcp configure` and `sanity init` offer to replace it with OAuth when run in a terminal, and leave it alone otherwise. Running `sanity logout` invalidates tokens saved by earlier CLI versions. If you added an API token to an agent's config yourself, revoke it in the project's API settings or with `sanity tokens` once you've switched.

  `sanity mcp configure` no longer requires you to be logged in to the CLI. It now finds current Antigravity installs (`~/.gemini/config/mcp_config.json`) and writes the settings file shared by the Cline VS Code extension and Cline CLI (`~/.cline/data/settings/cline_mcp_settings.json`), so Cline CLI is no longer listed separately.

### Bug Fixes

- **cli-core:** make the CLI config file readable by its owner only ([#2183](https://github.com/sanity-io/cli/pull/2183)) ([687c6e4](https://github.com/sanity-io/cli/commit/687c6e4d3c66df1224926cc5bd7ec8d8f20eb6ef))

  Since 6.0.0, the file that stores your CLI login (`~/.config/sanity/config.json`) could be created readable by other users on the same computer. The CLI now creates it readable only by you, and fixes an existing file the next time you run a command. If you use the CLI on a computer shared with other people, you can replace your login token by running `sanity logout` and then `sanity login`.

- **cli:** validate references within the same release ([#2106](https://github.com/sanity-io/cli/pull/2106)) ([72b1b50](https://github.com/sanity-io/cli/commit/72b1b504f3704d93d658c48653160d1cfab04095))
- **deps:** update oclif-tooling ([#2186](https://github.com/sanity-io/cli/pull/2186)) ([12528b9](https://github.com/sanity-io/cli/commit/12528b9ee2de1379f0814dca8e04df6695293d40))
- **deps:** update dependency is-installed-globally to ^1.0.1 ([#2190](https://github.com/sanity-io/cli/pull/2190)) ([9a68d56](https://github.com/sanity-io/cli/commit/9a68d56693866ba0a33a44bd712cecfcd4f0b081))
- Fix development server startup and dashboard links when HTTPS is enabled through Vite configuration. ([#2200](https://github.com/sanity-io/cli/pull/2200)) ([a07874a](https://github.com/sanity-io/cli/commit/a07874aa576f2dcc427060f22ceb9e20730ce6f8))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.15.1
    - @sanity/cli-build bumped to 7.2.1
    - @sanity/workbench-cli bumped to 2.16.1

## 8.29.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.28.2...cli-v8.29.0)

_2026-11-13_

### Features

- **build:** add `unstable_documentComponent` option to opt out of `_document` components ([#2180](https://github.com/sanity-io/cli/pull/2180)) ([721f9e3](https://github.com/sanity-io/cli/commit/721f9e34e5794a4029087515bdeb53a33407af5b))
- **workbench-cli:** build web workers from plain function exports ([#2177](https://github.com/sanity-io/cli/pull/2177)) ([e8b2f05](https://github.com/sanity-io/cli/commit/e8b2f05f6b2596b5873d0b5c1408d80a189010df))

### Bug Fixes

- **deps:** update vite and oxc dependencies ([#2160](https://github.com/sanity-io/cli/pull/2160)) ([b624cab](https://github.com/sanity-io/cli/commit/b624cab924f7e17d34eea2fbff6d50553a1f4521))
- **deploy:** explain when the deployment service is unavailable or unreachable ([#2145](https://github.com/sanity-io/cli/pull/2145)) ([0c16d20](https://github.com/sanity-io/cli/commit/0c16d20e6cf250284fbd92c313d41ec1dab68967))
- **deps:** update dependency picomatch to ^4.0.7 ([#2153](https://github.com/sanity-io/cli/pull/2153)) ([92c3a7f](https://github.com/sanity-io/cli/commit/92c3a7ff49402264b13e707a2a4806d459e12fb6))
- **deps:** update dependency console-table-printer to ^2.16.1 ([#2166](https://github.com/sanity-io/cli/pull/2166)) ([ac71848](https://github.com/sanity-io/cli/commit/ac718489fa6dc3a83b92b8dcf97a742b20694521))
- **deps:** update dependency eventsource to ^5.1.5 ([#2167](https://github.com/sanity-io/cli/pull/2167)) ([31e04e1](https://github.com/sanity-io/cli/commit/31e04e18eae25e00cd9128f0dfcebe8f7a16764b))
- **deps:** update dependency open to ^11.0.4 ([#2168](https://github.com/sanity-io/cli/pull/2168)) ([49ce43c](https://github.com/sanity-io/cli/commit/49ce43c708c908ed92df5089e9328910046809b2))
- **cli:** use @sanity/validation for document validation ([#2105](https://github.com/sanity-io/cli/pull/2105)) ([8ef6226](https://github.com/sanity-io/cli/commit/8ef6226d44a7c8b17396a69b339b5dd933d8271d))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 7.2.0
    - @sanity/cli-core bumped to 3.15.0
    - @sanity/workbench-cli bumped to 2.16.0

## 8.28.2

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.28.1...cli-v8.28.2)

_2026-11-10_

### Bug Fixes

- **cli:** install agent skills via the skills programmatic API ([#2156](https://github.com/sanity-io/cli/pull/2156)) ([f2e2cba](https://github.com/sanity-io/cli/commit/f2e2cba26d16b381ac8fddd1f938edce5cc8f2ec))

## 8.28.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.28.0...cli-v8.28.1)

_2026-11-10_

### Bug Fixes

- **deps:** update dependency tar-stream to ^3.2.2 ([#2142](https://github.com/sanity-io/cli/pull/2142)) ([9cd7aee](https://github.com/sanity-io/cli/commit/9cd7aee0853522a191a4c93462ec232558957cf6))
- **cli-build:** warn instead of failing when module server version check is unavailable ([#2096](https://github.com/sanity-io/cli/pull/2096)) ([adee5fe](https://github.com/sanity-io/cli/commit/adee5feb5f51ed30c5c46926fd26969758ac5e42))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 7.1.2
    - @sanity/cli-core bumped to 3.14.2
    - @sanity/workbench-cli bumped to 2.15.2

## 8.28.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.27.0...cli-v8.28.0)

_2026-11-06_

### Features

- **context:** `sanity context` commands are generated from the Context API spec, and move from imports to sources, syncs and documents ([#2064](https://github.com/sanity-io/cli/pull/2064)) ([aea7aa6](https://github.com/sanity-io/cli/commit/aea7aa6bd45c2248a6ff3e94fa0eff674e28e3b3))

  Most `sanity context` commands are now generated from the Context API's OpenAPI spec: one command per operation, with path parameters as arguments and query and body fields as flags, their types, enums and help text taken from the spec. Output is JSON with `--json`, otherwise a table or key-value lines.

  - `context sources` (`list`, `get`, `create`, `edit`, `delete`, `upload`, `sync`), `context sources syncs` (`list`, `get`, `confirm`, `discard`), `context documents` (`list`, `get`, `content`, `edit`, `delete`) and `context sync` replace `context imports` and `context refresh`, which the Context API no longer serves. Running a removed command names the one that replaced it.
  - New: `context instructions` (`create`, `edit`, `delete`) and `context mcp initial-context`.
  - Flags follow the spec's field names. `sources create` takes `--sanity-project-id` and `--sanity-dataset-id` for a dataset source, and `--include-paths`, `--exclude-paths`, `--max-depth`, `--page-limit`, `--sitemap-only` and `--ignore-query-parameters` for a crawl. `context update` drops `--refresh-enabled` and `--refresh-frequency`: syncs are scheduled per source with `context sources edit --sync-frequency`.
  - `--watch` waits for the job or sync a command starts, and every delete asks for confirmation unless `--yes` is passed.
  - Lists fetch 200 items a page, and `--limit` caps the total a list returns.

- **init:** tell agents to set up multi-resource TypeGen in app templates ([#2074](https://github.com/sanity-io/cli/pull/2074)) ([1c1031f](https://github.com/sanity-io/cli/commit/1c1031f6cad30ae4002b6e4bce6198b33ae3f64b))

### Bug Fixes

- **deps:** update sanity-tooling ([#2112](https://github.com/sanity-io/cli/pull/2112)) ([662cbb9](https://github.com/sanity-io/cli/commit/662cbb9ed64f9d5bea739c60d911e1522d1c8afb))
- adapt to sanity 6.22 and workflow-cli 0.37 ([#2113](https://github.com/sanity-io/cli/pull/2113)) ([662cbb9](https://github.com/sanity-io/cli/commit/662cbb9ed64f9d5bea739c60d911e1522d1c8afb))
- **deps:** unpin workflow-cli and engine ([#2114](https://github.com/sanity-io/cli/pull/2114)) ([c360e8e](https://github.com/sanity-io/cli/commit/c360e8e1b06eb3e033c746f7abf739430f179c9a))
- **context:** print v2026-11-03 in mcp endpoint urls ([#2120](https://github.com/sanity-io/cli/pull/2120)) ([fd33dc9](https://github.com/sanity-io/cli/commit/fd33dc92dd811b07c3e2052adbfff49fcc436873))
- **deps:** update dependency @sanity/runtime-cli to ^17.21.0 ([#2130](https://github.com/sanity-io/cli/pull/2130)) ([b005e4d](https://github.com/sanity-io/cli/commit/b005e4d45df0e95837532aa1b1f990577aec886c))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.15.1
    - @sanity/cli-build bumped to 7.1.1

## 8.27.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.26.0...cli-v8.27.0)

_2026-10-30_

### Features

- New `sanity context mcp` commands list, inspect, create, update, delete and check Context MCP endpoints. `update` and `delete` refuse endpoints a blueprint manages. ([#2086](https://github.com/sanity-io/cli/pull/2086)) ([6fc170e](https://github.com/sanity-io/cli/commit/6fc170e18295fb6edda38b0b86bd90a731afa137))

### Bug Fixes

- **deps:** bump @sanity/client to 8.13.0 ([#2092](https://github.com/sanity-io/cli/pull/2092)) ([0674a55](https://github.com/sanity-io/cli/commit/0674a55f252dac42aafc2cdc3c5ab87affe70d53))

## 8.26.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.25.0...cli-v8.26.0)

_2026-10-30_

### Features

- **cli:** auto-update standalone workbench apps ([#2040](https://github.com/sanity-io/cli/pull/2040)) ([0e8db45](https://github.com/sanity-io/cli/commit/0e8db4512a40c975173404b042d43e226467f356))
- **cli:** auto-update apps inside Workbench ([#2041](https://github.com/sanity-io/cli/pull/2041)) ([8b0d1e7](https://github.com/sanity-io/cli/commit/8b0d1e7aced1a4edcf5e003f76e69bb2e7c912d1))
- **typegen:** record typegen.resources usage in telemetry ([#2075](https://github.com/sanity-io/cli/pull/2075)) ([a435782](https://github.com/sanity-io/cli/commit/a43578257ca0f47e228f6d64c4428ac7972facc0))
- **schema:** accept explicit studio config path ([#2082](https://github.com/sanity-io/cli/pull/2082)) ([1800783](https://github.com/sanity-io/cli/commit/18007839c835c87a5554660957f0354a9c9bff24))
- **context:** update and delete refuse a knowledge base a blueprint manages ([#2085](https://github.com/sanity-io/cli/pull/2085)) ([54fb98d](https://github.com/sanity-io/cli/commit/54fb98d7fb858157265f73023960f1dcc97ee80f))

### Bug Fixes

- **deps:** upgrade @sanity/import and @sanity/export to 7.1.0 ([#2078](https://github.com/sanity-io/cli/pull/2078)) ([0a769a7](https://github.com/sanity-io/cli/commit/0a769a761075650f7487f53cb647de04cde479ea))
- **deploy:** offer existing apps on workbench deploys ([#2079](https://github.com/sanity-io/cli/pull/2079)) ([aa471fd](https://github.com/sanity-io/cli/commit/aa471fddcd87d1a6129395743708f852960852cf))
- **exec:** preserve script argument order ([#2081](https://github.com/sanity-io/cli/pull/2081)) ([06b89be](https://github.com/sanity-io/cli/commit/06b89beba4de987237bc43f3322e4fe4c1e5cc51))
- **cli:** stop bundling auto-updated packages ([#2087](https://github.com/sanity-io/cli/pull/2087)) ([814e76f](https://github.com/sanity-io/cli/commit/814e76f910a01059367ac18f4d6f3b2ebf01645f))
- redact sensitive cli telemetry while preserving usage metrics ([#1975](https://github.com/sanity-io/cli/pull/1975)) ([a605834](https://github.com/sanity-io/cli/commit/a605834a34d7ab5f2c31043cfd44077fee4a72b1))
- **cli:** replace typeid-js with uuid ([#2077](https://github.com/sanity-io/cli/pull/2077)) ([6eff2bc](https://github.com/sanity-io/cli/commit/6eff2bc160d44a50e777ad19d047f18d89dd307b))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.15.0
    - @sanity/cli-build bumped to 7.1.0
    - @sanity/cli-core bumped to 3.14.1

## 8.25.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.24.0...cli-v8.25.0)

_2026-10-27_

### Features

- allow sanity internal env to be used for a local override ([#2071](https://github.com/sanity-io/cli/pull/2071)) ([ba0ff29](https://github.com/sanity-io/cli/commit/ba0ff292d273a659db06eb0906da1db8d1ba1afb))

### Bug Fixes

- standardize on --project over --project-id ([#2073](https://github.com/sanity-io/cli/pull/2073)) ([f2bdd54](https://github.com/sanity-io/cli/commit/f2bdd549a01ba954ad4fabd5323924017a756362))
- Create a missing dataset when running `sanity init --yes --dataset <name>`, respecting `--visibility` and reusing existing datasets without changing them. ([b85d9fb](https://github.com/sanity-io/cli/commit/b85d9fb9e54d0eb9117a624a953ae364c7564b94))
- **cli:** reduce startup time with node compile cache ([#1746](https://github.com/sanity-io/cli/pull/1746)) ([c28db31](https://github.com/sanity-io/cli/commit/c28db31375953e97f5c17c2df78fd87e6f26b247))
- **cli:** pick up defineApplication without a dev restart ([#2070](https://github.com/sanity-io/cli/pull/2070)) ([bbd878c](https://github.com/sanity-io/cli/commit/bbd878c512bdd9157d4b5ab483f494104fc4dc88))
- **schema:** honor absolute `--path` in `schemas extract` ([#2034](https://github.com/sanity-io/cli/pull/2034)) ([5ffe2fc](https://github.com/sanity-io/cli/commit/5ffe2fcf186939cd1dd42748c101cbd47ace4184))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.14.0
    - @sanity/workbench-cli bumped to 2.14.1
    - @sanity/cli-build bumped to 7.0.3

## 8.24.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.23.0...cli-v8.24.0)

_2026-10-26_

### Features

- **init:** search organizations, projects and datasets ([#1984](https://github.com/sanity-io/cli/pull/1984)) ([1debe1d](https://github.com/sanity-io/cli/commit/1debe1de70ae57fe4e482d0c7888e8618a9d2eb4))

### Bug Fixes

- `sanity codemod dashboard` now offers to upgrade sanity (and, in SDK apps, `@sanity/sdk` and `@sanity/sdk-react`) to the latest version when it's too old for the Dashboard, keeps pnpm catalogs intact, and says what to edit when it can't upgrade a catalog itself ([9682501](https://github.com/sanity-io/cli/commit/96825014ce0408b8e9fc0fe88d6eceb19ef21bd8))
- **dependencies:** unpin runtime-cli ([#2062](https://github.com/sanity-io/cli/pull/2062)) ([5b31e6f](https://github.com/sanity-io/cli/commit/5b31e6f189c5bfd60df46f652dd33494c9b2e1c8))
- **deps:** update dependency eventsource to ^5.1.3 ([#2069](https://github.com/sanity-io/cli/pull/2069)) ([6a2f464](https://github.com/sanity-io/cli/commit/6a2f464d2ad425a405e5b14e98bae67ede2ddb06))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.13.0

## 8.23.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.22.1...cli-v8.23.0)

_2026-10-23_

### Features

- **deploy:** sync media-library aspect documents on config deploy (DAM-1821) ([#2018](https://github.com/sanity-io/cli/pull/2018)) ([fda50ee](https://github.com/sanity-io/cli/commit/fda50eebce218ccfccac0bbd9871a1d71327f367))
- **init:** add unlisted media-library-config template ([#2015](https://github.com/sanity-io/cli/pull/2015)) ([532a7d1](https://github.com/sanity-io/cli/commit/532a7d1ba986f58811d57a2a7e6c0c9e2a378af5))
- **media:** add sanity media prune-aspect-data (DAM-1877) ([#2019](https://github.com/sanity-io/cli/pull/2019)) ([3617575](https://github.com/sanity-io/cli/commit/361757532e72f2eef7a35a394e87e9299cc14807))
- **media:** add sanity media pull-aspects ([#2016](https://github.com/sanity-io/cli/pull/2016)) ([76998d7](https://github.com/sanity-io/cli/commit/76998d79d03171504c006617a84cb143e758aa3d))
- **media:** declare pulled aspects in sanity.cli.ts and offer init-time pull ([#2030](https://github.com/sanity-io/cli/pull/2030)) ([e66887a](https://github.com/sanity-io/cli/commit/e66887a4467b8d68907e5e4957eb8058bd1ed9d3))
- **context:** add issue commands for knowledge bases ([#2004](https://github.com/sanity-io/cli/pull/2004)) ([1546ca9](https://github.com/sanity-io/cli/commit/1546ca91cb85e1691ff6133f514d6e86af02847e))
- **context:** add entry commands for knowledge bases ([#2006](https://github.com/sanity-io/cli/pull/2006)) ([cd52e7b](https://github.com/sanity-io/cli/commit/cd52e7b3d37f8c68236490c516301790d05c0587))
- **context:** add query command for knowledge base documents ([#2007](https://github.com/sanity-io/cli/pull/2007)) ([bcf5da3](https://github.com/sanity-io/cli/commit/bcf5da327b89ef0407080c5223960d1a3744e1f7))

### Bug Fixes

- **deploy:** prevent a blueprint-managed app from being deployed by the deploy command ([#2052](https://github.com/sanity-io/cli/pull/2052)) ([36753c0](https://github.com/sanity-io/cli/commit/36753c0d6cf9dfe08ae04f271d635f70d27e8b8e))
- **exec:** run .cjs scripts without the Vite runner ([#2001](https://github.com/sanity-io/cli/pull/2001)) ([402149c](https://github.com/sanity-io/cli/commit/402149c4848d09a84c6e0a2297b13ba9ea8988ba))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 7.0.2
    - @sanity/cli-core bumped to 3.12.0
    - @sanity/workbench-cli bumped to 2.14.0

## 8.22.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.22.0...cli-v8.22.1)

_2026-10-22_

### Bug Fixes

- Change to the schema/manifest build interface to return schemaInputs instead of the full unserializable object. ([#1997](https://github.com/sanity-io/cli/pull/1997)) ([10c9e7b](https://github.com/sanity-io/cli/commit/10c9e7bd7d1844572f8ab8292a0d0832ebbd2e99))
- **schema:** make `sanity schema extract --watch` re-extract on changes ([#2014](https://github.com/sanity-io/cli/pull/2014)) ([f0c8d8b](https://github.com/sanity-io/cli/commit/f0c8d8b39f51a1504325147871f4008184947284))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.11.1
    - @sanity/cli-build bumped to 7.0.0
    - @sanity/workbench-cli bumped to 2.13.0

## 8.22.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.21.0...cli-v8.22.0)

_2026-10-21_

### Features

- **typegen:** support --watch with typegen.resources (beta) ([#1985](https://github.com/sanity-io/cli/pull/1985)) ([c48e02e](https://github.com/sanity-io/cli/commit/c48e02ef68ac9a995c01c6a491bfebddaa28b646))
- **codemod:** add dashboard codemod to move a project onto the Dashboard ([#2023](https://github.com/sanity-io/cli/pull/2023)) ([ac7b258](https://github.com/sanity-io/cli/commit/ac7b25811153047374e2db0688823c4072ee7d03))

### Bug Fixes

- **cli:** standardize json output and errors ([#1994](https://github.com/sanity-io/cli/pull/1994)) ([69ef7f7](https://github.com/sanity-io/cli/commit/69ef7f7a9713f0dc85fb15627a341732d833b848))
- Added validation to detect if a studio is managed by a blueprint and returns an error if a user tries to deploy via the deploy command ([#1988](https://github.com/sanity-io/cli/pull/1988)) ([fd8db14](https://github.com/sanity-io/cli/commit/fd8db14315565768446f046c473af6023fe7e5fd))
- **init:** track dataset selection and skips during app init ([#1998](https://github.com/sanity-io/cli/pull/1998)) ([8ea1b33](https://github.com/sanity-io/cli/commit/8ea1b33033144053199eabc945eb2c3100046e68))
- **deploy:** link workbench apps and studios by slug ([#2020](https://github.com/sanity-io/cli/pull/2020)) ([1ff8e2b](https://github.com/sanity-io/cli/commit/1ff8e2b2623d786af83f79c61deb327609181fc5))
- **deploy:** stop linking panel-only apps to an application route ([#2021](https://github.com/sanity-io/cli/pull/2021)) ([936bc3f](https://github.com/sanity-io/cli/commit/936bc3ffb6c7f68ff81522acac7ee2762a6ea8bb))
- **codemod:** exit cleanly once jscodeshift finishes ([#2025](https://github.com/sanity-io/cli/pull/2025)) ([f33c260](https://github.com/sanity-io/cli/commit/f33c260c19a5a3caf2233d46a401d233ca780b3f))
- **build:** return the module federation manifest from buildStudio and buildApp ([#2026](https://github.com/sanity-io/cli/pull/2026)) ([ee487dd](https://github.com/sanity-io/cli/commit/ee487ddb261dbd0d8936d1918a58263fa0a5f712))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.11.0
    - @sanity/workbench-cli bumped to 2.12.0
    - @sanity/cli-build bumped to 6.5.0

## 8.21.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.20.0...cli-v8.21.0)

_2026-10-19_

### Features

- **tokens:** list and delete organization tokens ([#1992](https://github.com/sanity-io/cli/pull/1992)) ([0c842e5](https://github.com/sanity-io/cli/commit/0c842e56b121a82713f657bee0f7df3bb9e9754d))

## 8.20.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.19.0...cli-v8.20.0)

_2026-10-18_

### Features

- add whoami command ([#1993](https://github.com/sanity-io/cli/pull/1993)) ([d5a67b1](https://github.com/sanity-io/cli/commit/d5a67b1bca28962151c5686eed71c149637f199d))

## 8.19.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.18.0...cli-v8.19.0)

_2026-10-17_

### Features

- **tokens:** create organization tokens with org permissions and project roles ([#1989](https://github.com/sanity-io/cli/pull/1989)) ([9f33a2f](https://github.com/sanity-io/cli/commit/9f33a2f1f4308e3c31c2cf1cd4db9544cd3d65c3))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.10.0

## 8.18.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.17.1...cli-v8.18.0)

_2026-10-16_

### Features

- **workbench-cli:** let worker services respond to event topics ([#1986](https://github.com/sanity-io/cli/pull/1986)) ([0940360](https://github.com/sanity-io/cli/commit/0940360e17dcafe2137c24d99e4ecb6c883ad3c2))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.11.0

## 8.17.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.17.0...cli-v8.17.1)

_2026-10-15_

### Bug Fixes

- **workbench-cli:** load window views without an entry ([#1982](https://github.com/sanity-io/cli/pull/1982)) ([c7876b8](https://github.com/sanity-io/cli/commit/c7876b88527317e296d27c2ca3d2c53c43fffe8b))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.10.0

## 8.17.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.16.0...cli-v8.17.0)

_2026-10-15_

### Features

- **deploy:** `--external` for federated studios ([#1965](https://github.com/sanity-io/cli/pull/1965)) ([62b3bee](https://github.com/sanity-io/cli/commit/62b3beeea3d81635dcb759421489b5cf0b84fa76))
- **workbench-cli:** give worker services a message bus ([#1970](https://github.com/sanity-io/cli/pull/1970)) ([6b2e917](https://github.com/sanity-io/cli/commit/6b2e917f4573df1a97c1f35df8cd4e2dc637c785))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.9.0

## 8.16.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.15.0...cli-v8.16.0)

_2026-10-08_

### Features

- **typegen:** generate types per dataset with typegen.resources (beta) ([#1952](https://github.com/sanity-io/cli/pull/1952)) ([68a314c](https://github.com/sanity-io/cli/commit/68a314c10669e5e606fa19202753320a8e6c27f1))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.9.0

## 8.15.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.14.0...cli-v8.15.0)

_2026-10-08_

### Features

- **init:** write `name` into the scaffolded `defineApplication` ([#1960](https://github.com/sanity-io/cli/pull/1960)) ([3860748](https://github.com/sanity-io/cli/commit/3860748873155ef8c0af90bb87650e760b069de6))

### Bug Fixes

- **deps:** update sanity-tooling ([#1955](https://github.com/sanity-io/cli/pull/1955)) ([9a3cf63](https://github.com/sanity-io/cli/commit/9a3cf631d084ed36a1bdeea1584d6be86d911213))
- **init:** fill in the organization ID for `--dashboard` studio projects ([#1959](https://github.com/sanity-io/cli/pull/1959)) ([ed5cf6b](https://github.com/sanity-io/cli/commit/ed5cf6b9f08ebe199a390ddc562cb0795c7c506d))
- **dev:** link to the app in the Dashboard instead of its home ([#1961](https://github.com/sanity-io/cli/pull/1961)) ([6603765](https://github.com/sanity-io/cli/commit/66037650f7fd32f17ff5d14c08d7f0d5fba6efa9))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 6.4.5
    - @sanity/workbench-cli bumped to 2.8.4

## 8.14.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.13.1...cli-v8.14.0)

_2026-10-05_

### Features

- **init:** add `--dashboard` (beta) and say Dashboard instead of workbench ([#1944](https://github.com/sanity-io/cli/pull/1944)) ([e57ee01](https://github.com/sanity-io/cli/commit/e57ee0119d8fcf80b3194d8993ed2f0a2d825308))

### Bug Fixes

- **init:** install App SDK v3, Sanity UI v4 and TypeScript 6 in new projects ([#1943](https://github.com/sanity-io/cli/pull/1943)) ([810de08](https://github.com/sanity-io/cli/commit/810de08ae1f0ec3e3a47e55265c7ae96f09b6d44))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 6.4.4
    - @sanity/workbench-cli bumped to 2.8.3

## 8.13.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.13.0...cli-v8.13.1)

_2026-10-02_

### Bug Fixes

- **cli:** speed up startup by deferring heavy imports ([#1929](https://github.com/sanity-io/cli/pull/1929)) ([2d8c511](https://github.com/sanity-io/cli/commit/2d8c511936532b2cd9dfe9700afaa8a424785136))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.8.1
    - @sanity/cli-core bumped to 3.8.2

## 8.13.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.12.0...cli-v8.13.0)

_2026-09-24_

### Features

- **cli:** accept an app id argument for sanity undeploy ([#1916](https://github.com/sanity-io/cli/pull/1916)) ([56dd76b](https://github.com/sanity-io/cli/commit/56dd76b8f9139e991846c7fa0353b750dd654f08))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.8.0
    - @sanity/cli-core bumped to 3.8.1

## 8.12.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.11.0...cli-v8.12.0)

_2026-09-18_

### Features

- **deploy:** support explicit unattended app creation ([#1901](https://github.com/sanity-io/cli/pull/1901)) ([95e8624](https://github.com/sanity-io/cli/commit/95e8624e443aefc6cbeacbb11b12421b9ab803fd))
- let plugins declare which of their commands are safe for programmatic invocation ([#1825](https://github.com/sanity-io/cli/pull/1825)) ([6b7de5d](https://github.com/sanity-io/cli/commit/6b7de5d44104c4a7d3a631db803f672fc1e959a7))

  Commands contributed by oclif plugins were unreachable from programmatic callers such as the MCP server, because the policy table only covered `@sanity/cli`'s own commands and only `SanityCommand` subclasses can run inside the CLI execution context. A plugin can now declare policies for the commands it contributes by pointing at a policy module from its package.json:

  ```json
  { "sanity": { "invocationPolicies": "./dist/invocationPolicies.js" } }
  ```

  The module exports an `invocationPolicies` table built from the new `@sanity/cli-core/commandPolicy` contract. Declaring a policy is a request, not a grant: entries for commands the plugin does not contribute are ignored, a plugin cannot take over a command the CLI already governs, and a command that does not extend `SanityCommand` is refused regardless of its policy. Plugins that declare nothing stay denied, so this changes no existing behaviour.

- expose --from-url flag for upload assets ([#1866](https://github.com/sanity-io/cli/pull/1866)) ([6d4a5f7](https://github.com/sanity-io/cli/commit/6d4a5f74c74f868112d4e1b3e86d2ba9fc8dd5d3))
- media library url ingest ([#1875](https://github.com/sanity-io/cli/pull/1875)) ([ac3a20c](https://github.com/sanity-io/cli/commit/ac3a20cd49b90d0abcdfed0f8dc8d472bbf3e783))

### Bug Fixes

- **deploy:** clarify app creation guidance ([#1903](https://github.com/sanity-io/cli/pull/1903)) ([938d869](https://github.com/sanity-io/cli/commit/938d869d8aaf410dba563b7ad458251bc6b115a4))
- **cli:** always use an OS-assigned free port for the local auth server to avoid conflicting with local IPv6 servers running on 4321 ([#1883](https://github.com/sanity-io/cli/pull/1883)) ([8dd3fa6](https://github.com/sanity-io/cli/commit/8dd3fa6bd68a545fcc720422f987b3c5383fcf3b))
- remove 'hidden' attribute for the workflows command ([#1894](https://github.com/sanity-io/cli/pull/1894)) ([0370c76](https://github.com/sanity-io/cli/commit/0370c76e89ee7ea6d505d54d2e41236d578ab151))
- **deps:** update sanity-tooling ([#1895](https://github.com/sanity-io/cli/pull/1895)) ([471c65f](https://github.com/sanity-io/cli/commit/471c65fe65b6f13b4d0ce70bf500c5f3fcd8d56b))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.8.0
    - @sanity/cli-build bumped to 6.4.0
    - @sanity/workbench-cli bumped to 2.5.2

## 8.11.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.10.0...cli-v8.11.0)

_2026-09-11_

### Features

- **login:** show sso in the default login menu ([#1874](https://github.com/sanity-io/cli/pull/1874)) ([5f35541](https://github.com/sanity-io/cli/commit/5f35541939f8fb15bf7b43ff445442799d3ea013))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.5.0

## 8.10.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.9.1...cli-v8.10.0)

_2026-09-10_

### Features

- add `--install` flag, update e2e tests ([#1853](https://github.com/sanity-io/cli/pull/1853)) ([6da410d](https://github.com/sanity-io/cli/commit/6da410d4808eb0dff2d518b31d781e2ec17b2644))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.4.3
    - @sanity/cli-build bumped to 6.3.1
    - @sanity/cli-core bumped to 3.7.0

## 8.9.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.9.0...cli-v8.9.1)

_2026-09-03_

### Bug Fixes

- **deps:** update sanity-tooling ([#1837](https://github.com/sanity-io/cli/pull/1837)) ([865305b](https://github.com/sanity-io/cli/commit/865305b14fac3e35e117710bb3724423cada6d5b))
- **deps:** update dependency @sanity/import to v7 ([#1838](https://github.com/sanity-io/cli/pull/1838)) ([d715b64](https://github.com/sanity-io/cli/commit/d715b645e18a5c1f39b78c4b50a949e9c7dd432d))
- **deps:** update dependency eventsource to v5 ([#1839](https://github.com/sanity-io/cli/pull/1839)) ([a2cc032](https://github.com/sanity-io/cli/commit/a2cc0322c7608be75ad6ec587f18621dd7139990))
- **workbench:** resolve singleton installation by application name ([#1847](https://github.com/sanity-io/cli/pull/1847)) ([60c4b2e](https://github.com/sanity-io/cli/commit/60c4b2ecb8237d879b0db7ef489e5c193687b702))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.4.2

## 8.9.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.8.0...cli-v8.9.0)

_2026-09-03_

### Features

- **typegen:** register query result types on a global SanityQueries interface ([#1840](https://github.com/sanity-io/cli/pull/1840)) ([4c653b9](https://github.com/sanity-io/cli/commit/4c653b9dde5bb56d194af848b0e3d50008f90299))

  `sanity typegen generate` now writes the query type map to a global `SanityQueries` interface, plus a compatibility bridge for older `@sanity/client` releases. Typed `client.fetch` and `sanityFetch` results no longer depend on resolving the same `@sanity/client` copy as the rest of the program.

  That means generated types work in strict pnpm and monorepo layouts where `@sanity/client` is not a direct dependency of the generated file, when multiple copies of the client are installed (for example one nested under `next-sanity`), and from every client entry point including `@sanity/client/stega` on `@sanity/client` 8.5.0 and the 7.x backport.

  The generated file no longer starts the type map with a side-effect `import "@sanity/client"`. Existing generated files that used `declare module '@sanity/client'` keep working unchanged.

### Bug Fixes

- **deploy:** send the configured app slug on redeploy ([#1841](https://github.com/sanity-io/cli/pull/1841)) ([379c185](https://github.com/sanity-io/cli/commit/379c1855517edc5067efc9562922a20b54c50e83))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.4.1

## 8.8.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.7.0...cli-v8.8.0)

_2026-09-03_

### Features

- **context:** add context topic with knowledge base create and list commands ([#1785](https://github.com/sanity-io/cli/pull/1785)) ([fe1114f](https://github.com/sanity-io/cli/commit/fe1114fbbaf340b64ff7e292c88c40689da39c4f))
- **context:** add knowledge base get, update and delete commands ([#1786](https://github.com/sanity-io/cli/pull/1786)) ([0cce117](https://github.com/sanity-io/cli/commit/0cce117d2fb38b2ac95a776181469c3d7cdae8e1))
- **context:** add knowledge base import commands ([#1787](https://github.com/sanity-io/cli/pull/1787)) ([6e16211](https://github.com/sanity-io/cli/commit/6e16211e018482c5de66aedb3e0ae43a1d3e5c7b))
- **context:** add build, refresh and job commands for knowledge bases ([#1789](https://github.com/sanity-io/cli/pull/1789)) ([6ab2e21](https://github.com/sanity-io/cli/commit/6ab2e211223eaf101532194601c52bee5e8d9871))
- **cli:** add Functions API to `sanity api` ([#1827](https://github.com/sanity-io/cli/pull/1827)) ([67e20ad](https://github.com/sanity-io/cli/commit/67e20ad5c27bf211d28c795112fdf4b6485bb007))
- **cli:** mark flags that are required in unattended mode as being required in `--help` ([#1766](https://github.com/sanity-io/cli/pull/1766)) ([8e472c1](https://github.com/sanity-io/cli/commit/8e472c14c6653556198b68a1c3769b9d42cebf22))

### Bug Fixes

- **cli:** remove accidentally introduced react-dom and react dependencies ([#1791](https://github.com/sanity-io/cli/pull/1791)) ([7075087](https://github.com/sanity-io/cli/commit/7075087fbd3d4025b804377dc214a5ed7dd19a36))
- scaffold workbench configurations using the stable `defineApplication` export. ([#1823](https://github.com/sanity-io/cli/pull/1823)) ([47dba3c](https://github.com/sanity-io/cli/commit/47dba3c810c8edf3cf0eea0c8b1966ad2b49d4f4))
- replace `tar-fs` with `tar` for archive packing and extraction ([#1796](https://github.com/sanity-io/cli/pull/1796)) ([d2b3576](https://github.com/sanity-io/cli/commit/d2b357638176c2c936ee3ddafd386d5617605d9f))
- **cli:** use Vite for `sanity exec` instead of tsx ([#1792](https://github.com/sanity-io/cli/pull/1792)) ([0b230cb](https://github.com/sanity-io/cli/commit/0b230cbb8d82317aec1fb5f9ef9135b6ab10cece))
- **deps:** update sanity-tooling ([#1831](https://github.com/sanity-io/cli/pull/1831)) ([a82ce5c](https://github.com/sanity-io/cli/commit/a82ce5c95f8ef7e63c2d6911e710cb51b7d35906))
- **cli:** remove dock prefix from view groups ([#1834](https://github.com/sanity-io/cli/pull/1834)) ([1f3adf8](https://github.com/sanity-io/cli/commit/1f3adf82c2a842bfbb2507d4e12b36d54ccf27b6))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.4.0
    - @sanity/cli-build bumped to 6.3.0
    - @sanity/cli-core bumped to 3.6.1

## 8.7.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.6.0...cli-v8.7.0)

_2026-09-01_

### Features

- serve a standalone entry point for all apps and studios ([#1815](https://github.com/sanity-io/cli/pull/1815)) ([ddfcdd1](https://github.com/sanity-io/cli/commit/ddfcdd185635ee189567161e79885cd35126fec8))

### Bug Fixes

- **deps:** update sanity-tooling ([#1801](https://github.com/sanity-io/cli/pull/1801)) ([d315241](https://github.com/sanity-io/cli/commit/d315241affc6405ce03abb99a509a0250f36c8c2))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.3.0
    - @sanity/cli-build bumped to 6.2.0
    - @sanity/cli-core bumped to 3.6.0

## 8.6.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.5.0...cli-v8.6.0)

_2026-09-01_

### Features

- extract build manifest logic from deployment ([#1777](https://github.com/sanity-io/cli/pull/1777)) ([f7bff14](https://github.com/sanity-io/cli/commit/f7bff14097322a59e814996b7d8962d4678ab216))

### Bug Fixes

- **deploy:** forward singleton flag during app creation ([#1778](https://github.com/sanity-io/cli/pull/1778)) ([d16ca8b](https://github.com/sanity-io/cli/commit/d16ca8bceb0f67dd4896b0ad8174f40a8d21a3b4))
- **cli-core:** disable ora stdin discarding so ctrl+c interrupts spinners ([#1784](https://github.com/sanity-io/cli/pull/1784)) ([56726e1](https://github.com/sanity-io/cli/commit/56726e1567077424b00043b88e7c50c51a510b57))
- **deps:** update dependency eventsource to ^4.1.1 ([#1805](https://github.com/sanity-io/cli/pull/1805)) ([bdcf1c0](https://github.com/sanity-io/cli/commit/bdcf1c0c58fb093ae8bbb7f1194d586b57fb9bb5))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 6.1.0
    - @sanity/workbench-cli bumped to 2.2.4
    - @sanity/cli-core bumped to 3.5.1

## 8.5.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.4.2...cli-v8.5.0)

_2026-08-27_

### Features

- **workflows:** mount Editorial Workflows CLI as `sanity workflows` (early access) ([#1733](https://github.com/sanity-io/cli/pull/1733)) ([875ae1c](https://github.com/sanity-io/cli/commit/875ae1c65caa8d07c7fe299634b854a1ab0e8e51))

  Adds `@sanity/workflow-cli` so Editorial Workflows commands are available as `sanity workflows …` (singular `sanity workflow …` also works). Early access. Requires a `sanity.workflow.ts` in the working directory; authenticate with `sanity login` or `SANITY_AUTH_TOKEN`. The standalone `sanity-workflows` / `npx @sanity/workflow-cli` binary remains supported.

  While in early access the topic is hidden from `sanity --help` and excluded from the published command reference. The commands run as normal, and `sanity workflows --help` lists them in full.

### Bug Fixes

- **cli-core:** support flags that are required in unattended mode and display them as required in unattended help ([#1765](https://github.com/sanity-io/cli/pull/1765)) ([1e839a9](https://github.com/sanity-io/cli/commit/1e839a9d2974f0fa013de4cf7f7fb4220166a1cc))
- **cli:** document that `--organization` is required for unattended `sanity init` ([#1764](https://github.com/sanity-io/cli/pull/1764)) ([9dcceea](https://github.com/sanity-io/cli/commit/9dcceead7c1ac36a15af3025410e672bb83957a9))
- preserve the app id when loading Studio config ([#1768](https://github.com/sanity-io/cli/pull/1768)) ([e31dfd5](https://github.com/sanity-io/cli/commit/e31dfd5f5d3adb4c3008d30f0d34ada37f74604e))
- **cli:** accept `-y` as an alias for `--yes` in `sanity media delete-aspect` ([#1776](https://github.com/sanity-io/cli/pull/1776)) ([7fb94cc](https://github.com/sanity-io/cli/commit/7fb94cca663b70cb7202485be4f089f6fca369dd))
- **cli:** accept `-y` as an alias for `--yes` in `sanity tokens delete` ([#1776](https://github.com/sanity-io/cli/pull/1776)) ([7fb94cc](https://github.com/sanity-io/cli/commit/7fb94cca663b70cb7202485be4f089f6fca369dd))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.5.0
    - @sanity/cli-build bumped to 6.0.2
    - @sanity/workbench-cli bumped to 2.2.3

## 8.4.2

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.4.1...cli-v8.4.2)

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
    - @sanity/cli-build bumped to 6.0.1

## 8.4.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.4.0...cli-v8.4.1)

_2026-08-26_

### Bug Fixes

- mark shopify init template as typescript only ([#1745](https://github.com/sanity-io/cli/pull/1745)) ([0e8d5b3](https://github.com/sanity-io/cli/commit/0e8d5b3ff69d6bd6295f21e5108153674b226b13))
- **workbench:** enforce app-wide interface name uniqueness ([#1760](https://github.com/sanity-io/cli/pull/1760)) ([027db7f](https://github.com/sanity-io/cli/commit/027db7f9792757243e94e76c7924012dd5a002ed))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.2.1

## 8.4.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.3.0...cli-v8.4.0)

_2026-08-26_

### Features

- make name the application identity, slug the address ([#1748](https://github.com/sanity-io/cli/pull/1748)) ([cec18fc](https://github.com/sanity-io/cli/commit/cec18fc56c7874b890797c5679ba9fd2ac561303))
- **workbench:** enable type-safe window, panel, and tile declarations ([#1755](https://github.com/sanity-io/cli/pull/1755)) ([36b61b3](https://github.com/sanity-io/cli/commit/36b61b39d1d09010fa68098d2064d3dab51cdbd3))
- **workbench:** stabilize unstable_defineApp ([#1756](https://github.com/sanity-io/cli/pull/1756)) ([69a180e](https://github.com/sanity-io/cli/commit/69a180ec221e5762e56b7afef59ea952e4d3fee3))
- **workbench:** align application workers with the web worker api ([#1757](https://github.com/sanity-io/cli/pull/1757)) ([ee095b5](https://github.com/sanity-io/cli/commit/ee095b5fe9f2268d4d542e5eb170c5d111eb6832))
- **workbench:** rename view type discriminator to surface ([#1759](https://github.com/sanity-io/cli/pull/1759)) ([d9bd013](https://github.com/sanity-io/cli/commit/d9bd01305e08d5c5dc5a006a50d899453283b1c7))

### Bug Fixes

- Move manifest logic into cli-build package to support blueprints deployment ([#1744](https://github.com/sanity-io/cli/pull/1744)) ([0f174c6](https://github.com/sanity-io/cli/commit/0f174c61e7cf84eda9c2de0b01a0e15224a2d5e2))
- append content-hash to remote-entry ([#1747](https://github.com/sanity-io/cli/pull/1747)) ([aae7de5](https://github.com/sanity-io/cli/commit/aae7de5d1a0ac2a021f1a6eb0e7f89e62b623817))
- reduce dependency on lodash-es ([#1750](https://github.com/sanity-io/cli/pull/1750)) ([4a2dcce](https://github.com/sanity-io/cli/commit/4a2dcce5bbdbe42011cb6abf8b84a3c9cf030ea9))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 6.0.0
    - @sanity/workbench-cli bumped to 2.2.0
    - @sanity/cli-core bumped to 3.4.0

## 8.3.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.2.1...cli-v8.3.0)

_2026-08-24_

### Features

- include source of auth token in `sanity debug` ([#1690](https://github.com/sanity-io/cli/pull/1690)) ([e64da59](https://github.com/sanity-io/cli/commit/e64da593359c6b8de6d62a07a0a7a07f77a11d3a))

### Bug Fixes

- **cli:** remove react-dom dependency by loading from the local Studio project ([#1716](https://github.com/sanity-io/cli/pull/1716)) ([63dda1a](https://github.com/sanity-io/cli/commit/63dda1a687981d4870a5b9e12fa8f12b2bf9c48f))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.3.0
    - @sanity/cli-build bumped to 5.3.1
    - @sanity/workbench-cli bumped to 2.1.0

## 8.2.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.2.0...cli-v8.2.1)

_2026-08-20_

### Bug Fixes

- **deps:** upgrade `@sanity/import` to v6.0.4 ([#1736](https://github.com/sanity-io/cli/pull/1736)) ([7dc74fe](https://github.com/sanity-io/cli/commit/7dc74fe7d1ab85aa58273111f47ffa0ab5dc34bf))

## 8.2.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.1.0...cli-v8.2.0)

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
    - @sanity/cli-build bumped to 5.3.0
    - @sanity/cli-core bumped to 3.2.0

## 8.1.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.0.3...cli-v8.1.0)

_2026-08-19_

### Features

- update bootstrapped `eslint` and `@sanity/eslint-config-studio` dependencies ([#1709](https://github.com/sanity-io/cli/pull/1709)) ([2dfa122](https://github.com/sanity-io/cli/commit/2dfa12269ad5a5b8c381d48a6db312fc32c05ef5))
- **new:** stop writing the robot token into the website env ([#1718](https://github.com/sanity-io/cli/pull/1718)) ([4f95f69](https://github.com/sanity-io/cli/commit/4f95f694a99f4bd82ee925af9fd05616ebc33311))

### Bug Fixes

- **cli:** tag asset upload requests ([#1728](https://github.com/sanity-io/cli/pull/1728)) ([dc1cf7c](https://github.com/sanity-io/cli/commit/dc1cf7c6c4901c467428231d9b15cbccc96198bb))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.0.2

## 8.0.3

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.0.2...cli-v8.0.3)

_2026-08-18_

### Bug Fixes

- **cli:** stop documents validate failing on a worker cloning error ([#1720](https://github.com/sanity-io/cli/pull/1720)) ([18ee05e](https://github.com/sanity-io/cli/commit/18ee05e7d7ca320c7797414df8f5d6e3b14a5152))

## 8.0.2

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.0.1...cli-v8.0.2)

_2026-08-18_

### Bug Fixes

- Migrate `@sanity/cli-core/request` to get-it v9 and upgrade `@sanity/client` to v8 ([#1534](https://github.com/sanity-io/cli/pull/1534)) ([9230315](https://github.com/sanity-io/cli/commit/92303158f7737bc21e40d4dc208e5158445cb0cd))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 3.1.0
    - @sanity/cli-build bumped to 5.2.1

## 8.0.1

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v8.0.0...cli-v8.0.1)

_2026-08-17_

### Bug Fixes

- pin `@sanity/eslint-config-studio` to `^6` in the `sanity init` studio and SDK app templates, so scaffolded projects resolve against the `eslint@^9` they also pin instead of failing with `ERESOLVE` ([#1708](https://github.com/sanity-io/cli/pull/1708)) ([f950dbd](https://github.com/sanity-io/cli/commit/f950dbdf89515276e9e655708bd437fc2cb7021e))
- **cli:** improve assets upload error guidance ([#1704](https://github.com/sanity-io/cli/pull/1704)) ([64c17d0](https://github.com/sanity-io/cli/commit/64c17d01cd70ca772902c3b9f0b8ddd434e83ef0))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.0.1

## 8.0.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v7.18.0...cli-v8.0.0)

_2026-08-14_

### ⚠ BREAKING CHANGES

- **cli:** unify the --json shape of deploy and undeploy ([#1691](https://github.com/sanity-io/cli/pull/1691)) ([8ed25bb](https://github.com/sanity-io/cli/commit/8ed25bbc0c2e2b3365d5b3dcd88567563ae9ab5a))
- **tokens:** migrate token management to the Access API ([#1646](https://github.com/sanity-io/cli/pull/1646)) ([11e6818](https://github.com/sanity-io/cli/commit/11e6818f9a5ae180c2e7ea69404693d7c17d0505))

  The `tokens create`, `tokens list` and `tokens delete` commands are now backed by the Access API, and `--json` output returns its token shape verbatim. To migrate:

  - `tokens create --json`: read the secret from `.token` instead of `.key`
  - `tokens list --json`: roles now live in `.memberships[].roleNames` instead of `.roles[].name`; `createdBy`, `permissions`, `projectUserId` and `lastUsedAt` are no longer returned
  - `.id` is still the identifier to pass to `tokens delete`, but existing ids change with the backing API
  - `tokens list` shows role names instead of display titles, and no longer includes organization-managed tokens, which cannot be managed at project scope

### Features

- **assets:** add `sanity assets upload` for uploading a local image or file to a dataset ([#1684](https://github.com/sanity-io/cli/pull/1684)) ([1318c3c](https://github.com/sanity-io/cli/commit/1318c3c2c402cc1e1a3dd32f0df433bea25876bd))
- **workbench:** key a dev app's id on its slug ([#1667](https://github.com/sanity-io/cli/pull/1667)) ([e11a2d3](https://github.com/sanity-io/cli/commit/e11a2d3d7f72beb5575f0cde1f455cc8e39a01d0))
- adopt typegen CLI integration ([#1634](https://github.com/sanity-io/cli/pull/1634)) ([45406ea](https://github.com/sanity-io/cli/commit/45406ea76e40cd63f70b658d656ef75a4059a889))
- **cli:** show synced Shopify metafields in the Shopify templates ([#1624](https://github.com/sanity-io/cli/pull/1624)) ([119cc1d](https://github.com/sanity-io/cli/commit/119cc1df08f95be071f9954f29a4529c8d392605))
- **cli:** add claim url to studio url hash fragment ([#1645](https://github.com/sanity-io/cli/pull/1645)) ([573b5c1](https://github.com/sanity-io/cli/commit/573b5c1c596c43dde9030a39c119402459a93a1e))
- send deployment access array for workbench studios ([#1676](https://github.com/sanity-io/cli/pull/1676)) ([3601ecf](https://github.com/sanity-io/cli/commit/3601ecfa7ff232ed42caf67d9e7b98847222b605))
- add resource bindings script tag ([#1678](https://github.com/sanity-io/cli/pull/1678)) ([f1b284c](https://github.com/sanity-io/cli/commit/f1b284c1a4d8b09afa5d4c224d25754e946e06ec))
- **tokens:** support token expiry on create and in list output ([#1646](https://github.com/sanity-io/cli/pull/1646)) ([11e6818](https://github.com/sanity-io/cli/commit/11e6818f9a5ae180c2e7ea69404693d7c17d0505))

  `tokens create --expires-at <date>` sets an expiry (ISO 8601 date or timestamp); interactive runs offer the same presets as sanity.io/manage. `tokens list` shows expiry in a new Expires column.

- **tokens:** add tokens rotate command ([#1646](https://github.com/sanity-io/cli/pull/1646)) ([11e6818](https://github.com/sanity-io/cli/commit/11e6818f9a5ae180c2e7ea69404693d7c17d0505))

  `echo "$SANITY_TOKEN" | sanity tokens rotate` replaces a token's secret while preserving its roles and expiry. The token is read from standard input to keep secrets out of shell history (`-t, --token` is also accepted); the previous secret is revoked immediately.

### Bug Fixes

- **deps:** bump groq-js to v2 ([#1597](https://github.com/sanity-io/cli/pull/1597)) ([3f02e03](https://github.com/sanity-io/cli/commit/3f02e03456343960c9e903574990f7dd4c231f2a))
- **dev:** align dev server typegen defaults with `sanity typegen generate` ([#1426](https://github.com/sanity-io/cli/pull/1426)) ([1e5b783](https://github.com/sanity-io/cli/commit/1e5b7839caff1c005c2cc171e40979dc515921e7))
- **deploy:** show schema extraction errors during studio deploy ([#1677](https://github.com/sanity-io/cli/pull/1677)) ([9a272d3](https://github.com/sanity-io/cli/commit/9a272d30219f86fa489382689f032c360c51193c))
- **migrations:** preserve progress counts and transaction log URLs on failure ([#1688](https://github.com/sanity-io/cli/pull/1688)) ([77fa67e](https://github.com/sanity-io/cli/commit/77fa67ed183a4450f50ac2f142ecc78f14df02c8))
- **cli:** add command-owned telemetry redaction ([#1694](https://github.com/sanity-io/cli/pull/1694)) ([4277bf3](https://github.com/sanity-io/cli/commit/4277bf36454cc37cec805cd13514925f2f876377))
- **cli:** trim deploy payload and undeploy dry-run output ([#1696](https://github.com/sanity-io/cli/pull/1696)) ([1462d82](https://github.com/sanity-io/cli/commit/1462d8236f67a706397ca774fb3f9abaf4929cd6))
- **deps:** refresh transitive dependencies and remove brittle security overrides ([#1664](https://github.com/sanity-io/cli/pull/1664)) ([469ffd1](https://github.com/sanity-io/cli/commit/469ffd1293197e54ae000a830d99ff8e7149548a))
- **dev:** announce the pre-claim Studio sign-in URL (`#token=`) only for locally unclaimed projects ([#1699](https://github.com/sanity-io/cli/pull/1699)) ([6b51fed](https://github.com/sanity-io/cli/commit/6b51fed2b142b9b8572b6940db76e772995a6eac))
- **cli:** resolve command topic aliases in programmatic CLI invocations ([#1689](https://github.com/sanity-io/cli/pull/1689)) ([6aebbdc](https://github.com/sanity-io/cli/commit/6aebbdc82b5b39f0b5ba6765f0afdf3cdedc118f))
- **cli:** keep table output within the terminal width ([#1680](https://github.com/sanity-io/cli/pull/1680)) ([7271125](https://github.com/sanity-io/cli/commit/7271125a899828a54d360d96986b7379a6fa4b16))

  CLI tables now wrap long values instead of truncating content and preserve borders when Unicode width estimates differ.

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 2.0.0
    - @sanity/cli-build bumped to 5.2.0
    - @sanity/cli-core bumped to 3.0.0

## 7.18.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v7.17.0...cli-v7.18.0)

_2026-08-04_

### Features

- **new:** add `sanity new --instructions` to print the sanity.new setup guide verbatim ([#1666](https://github.com/sanity-io/cli/pull/1666)) ([aa934e2](https://github.com/sanity-io/cli/commit/aa934e29d24581b044ba5c0857e7b862325c30b9))

### Bug Fixes

- **cli:** disallow setting cookies in programmatic `sanity api` invocations ([#1657](https://github.com/sanity-io/cli/pull/1657)) ([9361c25](https://github.com/sanity-io/cli/commit/9361c25c32136f4cab5becc8a4904ce39b07ccd4))

  Fixes a bug that allows users to provide a `Cookie` header to `sanity api` when using `run_sanity_cli` via the Sanity MCP server.

- **cli:** disallow url-embedded credentials in programmatic `sanity api` invocations ([#1655](https://github.com/sanity-io/cli/pull/1655)) ([67041e5](https://github.com/sanity-io/cli/commit/67041e5594f911475cc4065e72a561d96f700c36))

  Fixes a bug that allows users to specify a username and password in the URL passed to `sanity api` when using `run_sanity_cli` via the Sanity MCP server.

- ensure programmatic CLI calls don't use host lineage or debug configuration ([#1658](https://github.com/sanity-io/cli/pull/1658)) ([858a487](https://github.com/sanity-io/cli/commit/858a487e53b4f475c829e52267770f571d311cfa))

  Fixes a bug where programmatic CLI use would inherit the host's [Sanity lineage](https://www.sanity.io/docs/functions/functions-cheatsheet#k7a3b783ece7d) and `DEBUG` configuration

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 2.8.1

## 7.17.0

[Compare changes](https://github.com/sanity-io/cli/compare/cli-v7.16.0...cli-v7.17.0)

_2026-08-04_

### Features

- **cli:** sanity -v now works as an alias for sanity --version ([#1649](https://github.com/sanity-io/cli/pull/1649)) ([75697ae](https://github.com/sanity-io/cli/commit/75697ae0943344c7be07b77aa68ab94b28fee361))
- **workbench:** register tile view type ([#1659](https://github.com/sanity-io/cli/pull/1659)) ([1ae4d8e](https://github.com/sanity-io/cli/commit/1ae4d8e1ae625e08fca3ae1273fab46f91c33677))

### Bug Fixes

- **init:** bump shopify template plugin pins for sanity 6 compatibility ([#1643](https://github.com/sanity-io/cli/pull/1643)) ([280b621](https://github.com/sanity-io/cli/commit/280b62190264f63b6271c29b7bab9680087d0e78))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 1.10.0

## [7.16.0](https://github.com/sanity-io/cli/compare/cli-v7.15.1...cli-v7.16.0)

_2026-08-03_

### Features

- **workbench:** drop `name` from unstable_defineApp ([#1631](https://github.com/sanity-io/cli/pull/1631)) ([b11a64b](https://github.com/sanity-io/cli/commit/b11a64b65401e9baa93ad318486baa5c9c55480e))
- **cli:** add sanity new, sanity projects unclaimed ([#1622](https://github.com/sanity-io/cli/pull/1622)) ([558b79b](https://github.com/sanity-io/cli/commit/558b79bb5218e7ba6e3b970c2140121ed99e262e))
- **workbench:** register asset_source view type ([#1638](https://github.com/sanity-io/cli/pull/1638)) ([7eae909](https://github.com/sanity-io/cli/commit/7eae9097aa1278a5d97ff41e8526dbd41f040434))
- **cli:** show terms of service in sanity new ([#1642](https://github.com/sanity-io/cli/pull/1642)) ([ccc4875](https://github.com/sanity-io/cli/commit/ccc487584317980ca44894795b82e9abb3ce8382))

### Bug Fixes

- **deploy:** build and deploy a federated studio with its installed package versions rather than silently ignoring `deployment.autoUpdates`, report the existing app id when its slug is already taken, and apply the app's `visibility` ([#1635](https://github.com/sanity-io/cli/pull/1635)) ([206c037](https://github.com/sanity-io/cli/commit/206c0371b56ab852ea779ccf258e1ddfc1488ac3))
- **cli:** show table output when commands are run programmatically ([#1648](https://github.com/sanity-io/cli/pull/1648)) ([3798bbe](https://github.com/sanity-io/cli/commit/3798bbe275d1e92bb0a6f677f81b229361fa002d))

  Commands that render tables, such as `sanity users list`, produced no output when invoked programmatically instead of from a terminal. `sanity users list` now also reports when a project has no members rather than printing an empty table.

- **init:** use @sanity/icons v5 de-barrelled imports in templates ([#1623](https://github.com/sanity-io/cli/pull/1623)) ([5533567](https://github.com/sanity-io/cli/commit/5533567c49df404c8059b86f599a1db2a65c5b01))
- **config:** stop workbench types from leaking into app config ([#1632](https://github.com/sanity-io/cli/pull/1632)) ([b63bae4](https://github.com/sanity-io/cli/commit/b63bae404e8fc98cb3eefba1e0b978f7b3ae5975))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 1.9.0
    - @sanity/cli-core bumped to 2.8.0

## [7.15.1](https://github.com/sanity-io/cli/compare/cli-v7.15.0...cli-v7.15.1)

_2026-07-29_

### Bug Fixes

- Stricter context for cli invoke ([#1618](https://github.com/sanity-io/cli/pull/1618)) ([f857468](https://github.com/sanity-io/cli/commit/f85746877a7913bbab5c7cf43c4d6dbacd09504e))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 2.7.1

## [7.15.0](https://github.com/sanity-io/cli/compare/cli-v7.14.0...cli-v7.15.0)

_2026-07-29_

### Features

- support providing sanityEnv to execution context ([#1608](https://github.com/sanity-io/cli/pull/1608)) ([161efb5](https://github.com/sanity-io/cli/commit/161efb54ec091c2c9603b6e6e469deb12fd374a1))
- return commandId in InvokeSanityCliResult ([#1609](https://github.com/sanity-io/cli/pull/1609)) ([29d220a](https://github.com/sanity-io/cli/commit/29d220a9bdcf698189402159f85b2909ca30aa99))

### Bug Fixes

- **cli:** update MCP policy command set to prevent authentication overrides for `sanity api` ([#1611](https://github.com/sanity-io/cli/pull/1611)) ([c508d5e](https://github.com/sanity-io/cli/commit/c508d5e6c8154b1ce5e94d4424c53a20e3e556dc))
- bump Sanity package baselines in catalog and CLI manifest ([#1606](https://github.com/sanity-io/cli/pull/1606)) ([fdfd3e4](https://github.com/sanity-io/cli/commit/fdfd3e4dac329955337fb2fb802fc9c2e7c475f1))
- **cli:** move --with-token argument to be first in sanity login ([#1589](https://github.com/sanity-io/cli/pull/1589)) ([32d18dc](https://github.com/sanity-io/cli/commit/32d18dcb613180b90b561d9c011e65df39372cd9))
- **cli:** handle `PrettyPrintableError`s thrown during `invokeSanityCli()` execution, including error code, suggestions, and references ([#1612](https://github.com/sanity-io/cli/pull/1612)) ([20896ec](https://github.com/sanity-io/cli/commit/20896eccaa9fe66bb26e56e481a7e6227cc9ea08))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 5.1.0
    - @sanity/cli-core bumped to 2.7.0
    - @sanity/workbench-cli bumped to 1.8.0

## [7.14.0](https://github.com/sanity-io/cli/compare/cli-v7.13.0...cli-v7.14.0)

_2026-07-28_

### Features

- Invoke allowed commands from outside the cli ([#1598](https://github.com/sanity-io/cli/pull/1598)) ([93f54ec](https://github.com/sanity-io/cli/commit/93f54ecafb5fb039633b6d60024c96b9d733573c))

### Bug Fixes

- **cli:** note --skip-history before prompting in dataset copy ([#1603](https://github.com/sanity-io/cli/pull/1603)) ([2ae1c1e](https://github.com/sanity-io/cli/commit/2ae1c1e5881002ee651636502dfba1537f02e54f))
- **deploy:** when a workbench app's slug is already taken, report the existing app id and how to reuse it via `deployment.appId` ([#1596](https://github.com/sanity-io/cli/pull/1596)) ([d988745](https://github.com/sanity-io/cli/commit/d9887459fcf9e1c98ff4df06c0af7f0798f68e3f))
- **cli:** honor packageManager field and check package-lock.json last when detecting package manager ([#1588](https://github.com/sanity-io/cli/pull/1588)) ([bb5a2de](https://github.com/sanity-io/cli/commit/bb5a2deb84e2e9051aaca26f39317fbcec5e04ab))
- **cli:** auto-set strictExecutionOrder when unstable_bundledDev is enabled ([#1591](https://github.com/sanity-io/cli/pull/1591)) ([ff14024](https://github.com/sanity-io/cli/commit/ff1402422883d6444698a39230a62465bdd124d6))
- **workbench:** output federation static assets to static dir ([#1594](https://github.com/sanity-io/cli/pull/1594)) ([643f3d4](https://github.com/sanity-io/cli/commit/643f3d471fc913d4a66b5c18f8e73ec48eea0075))
- **cli:** stop printing "null" as the user when authenticating with a token ([#1604](https://github.com/sanity-io/cli/pull/1604)) ([513a5ab](https://github.com/sanity-io/cli/commit/513a5ab18f50f64b663a901de0dab5f0dc9deb10))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 1.7.2
    - @sanity/cli-core bumped to 2.6.0

## [7.13.0](https://github.com/sanity-io/cli/compare/cli-v7.12.1...cli-v7.13.0)

_2026-07-23_

### Features

- add `sanity api` command for direct HTTP API access ([#1561](https://github.com/sanity-io/cli/pull/1561)) ([f6fd22c](https://github.com/sanity-io/cli/commit/f6fd22ccd40bb8346e8ecdb5e0cfe54d62f54823))

### Bug Fixes

- Move all user interactivity (except for a couple of log outputs) out of cli-build so that we can customize how events are handled in the Runtime CLI. ([#1585](https://github.com/sanity-io/cli/pull/1585)) ([98ae742](https://github.com/sanity-io/cli/commit/98ae742572f6da3e332d059d24216a46914c419c))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 5.0.0

## [7.12.1](https://github.com/sanity-io/cli/compare/cli-v7.12.0...cli-v7.12.1)

_2026-07-22_

### Bug Fixes

- **workbench:** derive config id with Web Crypto ([#1575](https://github.com/sanity-io/cli/pull/1575)) ([d3e59eb](https://github.com/sanity-io/cli/commit/d3e59eb08ac3746fc03db6ddedf60fef5f47244c))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 1.7.1

## [7.12.0](https://github.com/sanity-io/cli/compare/cli-v7.11.0...cli-v7.12.0)

_2026-07-21_

### Features

- **workbench:** centralize app id generation ([#1540](https://github.com/sanity-io/cli/pull/1540)) ([abc8897](https://github.com/sanity-io/cli/commit/abc88976b631a7f47bb0071ec37d59ff0e7fe5dd))

### Bug Fixes

- **cli:** scaffold workbench apps with sanity@latest ([#1573](https://github.com/sanity-io/cli/pull/1573)) ([5a196bf](https://github.com/sanity-io/cli/commit/5a196bfc35f3c31ee6772596685c95a866f6eeb9))
- **init:** pre-fill workbench app slug from the entered name/title ([#1574](https://github.com/sanity-io/cli/pull/1574)) ([a66212c](https://github.com/sanity-io/cli/commit/a66212cb4330dc040ea9f856f1976aca21f85c1e))
- **workbench:** sync app visibility on redeploy ([#1565](https://github.com/sanity-io/cli/pull/1565)) ([a41c5a4](https://github.com/sanity-io/cli/commit/a41c5a436ba292ae13e5e7138f53599f01b0745e))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 1.7.0

## [7.11.0](https://github.com/sanity-io/cli/compare/cli-v7.10.0...cli-v7.11.0)

_2026-07-20_

### Features

- **cli:** support unattended mode for media library commands ([#1502](https://github.com/sanity-io/cli/pull/1502)) ([73750ab](https://github.com/sanity-io/cli/commit/73750aba22cf9ce193715c6810798b1b72316319))

  Add flags for aspect names and titles, accept media library IDs without prompting, require confirmation
  for destructive actions, and default export destinations.

- **cli:** support unattended mode for GraphQL and schema commands ([#1500](https://github.com/sanity-io/cli/pull/1500)) ([57e1813](https://github.com/sanity-io/cli/commit/57e1813cbe8b51f6ac3d88f416d28592aa7b6b08))

  Require `--force` or `--yes` for confirmation-gated operations, keep schema JSON machine-readable,
  and distinguish usage errors from cancellations.

- **cli:** rename tokens add to tokens create ([#1566](https://github.com/sanity-io/cli/pull/1566)) ([c613cc6](https://github.com/sanity-io/cli/commit/c613cc6f44d1829e38526fb71fc71ef2f05986ee))

  Rename the `sanity tokens add` command to `sanity tokens create`, while preserving the old alias for backward compatibility.

- **cli:** require confirmation for unattended undeploys ([#1504](https://github.com/sanity-io/cli/pull/1504)) ([e55f659](https://github.com/sanity-io/cli/commit/e55f659292d40754d8895e240f73bdfd4a36dc3c))

  Require `--yes` instead of treating non-interactive or JSON output as consent, distinguish usage
  errors from cancellations, and keep JSON errors machine-readable.

- **cli:** support unattended mode in document commands ([#1499](https://github.com/sanity-io/cli/pull/1499)) ([0f82b3d](https://github.com/sanity-io/cli/commit/0f82b3d5858eab64782ab826e2a7acf95d64e918))

  Require file input instead of opening an editor, skip validation confirmations, and distinguish usage
  errors from cancellations.

- **workbench:** make `slug` required ([#1564](https://github.com/sanity-io/cli/pull/1564)) ([e5c9360](https://github.com/sanity-io/cli/commit/e5c93600265b9da1407b59eddf79d54103771b92))
- **cli:** support unattended mode in advanced dataset commands ([#1498](https://github.com/sanity-io/cli/pull/1498)) ([fb5247c](https://github.com/sanity-io/cli/commit/fb5247cab0aff4f51b806a7cc6b9fcff005682de))

  Return usage errors instead of prompting for missing alias, dataset, confirmation, or embeddings
  values, while allowing unlinked aliases without a target dataset.

- **cli:** support unattended mode for admin commands ([#1496](https://github.com/sanity-io/cli/pull/1496)) ([3ff6c1f](https://github.com/sanity-io/cli/commit/3ff6c1f8670d6155e56afd42a6560f37c9ef4ae5))

  Add deterministic defaults and required flags for CORS, token, and user commands that previously
  prompted.

### Bug Fixes

- **cli:** provide actionable login guidance ([#1562](https://github.com/sanity-io/cli/pull/1562)) ([6343fc5](https://github.com/sanity-io/cli/commit/6343fc5642c65843f675a0b8a7ec75e229c332d8))

  Show token, provider, and SSO login commands when authentication is required, and list accepted
  provider IDs in `sanity login --help`.

- **cli:** support unattended mode in dataset lifecycle commands ([#1497](https://github.com/sanity-io/cli/pull/1497)) ([1e4332b](https://github.com/sanity-io/cli/commit/1e4332bd28d06be8c656775ea00302d4c2e4d36c))

  Use deterministic export and backup paths, and return usage errors instead of prompting for missing
  input or overwrite confirmation.

- **workbench:** deploy icons for workbench apps and studios ([#1518](https://github.com/sanity-io/cli/pull/1518)) ([20d9ff2](https://github.com/sanity-io/cli/commit/20d9ff2a8c774532e64877e79080350dc7ec1fda))
- move migration topic into CLI ([#1322](https://github.com/sanity-io/cli/pull/1322)) ([8c94e22](https://github.com/sanity-io/cli/commit/8c94e22b427fa8e995a6ed8a077a87bc6f6c5319))
- **init:** report all missing unattended options ([#1536](https://github.com/sanity-io/cli/pull/1536)) ([b683ef1](https://github.com/sanity-io/cli/commit/b683ef164bb77f6926ecd39cda9bc88e2eae7297))

  Validate output path, project selection, and organization prerequisites together so unattended
  `sanity init` runs report every applicable usage error in one pass.

- **workbench:** serve built apps with `sanity start` ([#1547](https://github.com/sanity-io/cli/pull/1547)) ([6012a04](https://github.com/sanity-io/cli/commit/6012a049f3db217f7a286d681bbeac5cba495aca))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 1.6.0
    - @sanity/cli-core bumped to 2.5.1
    - @sanity/cli-build bumped to 4.1.1

## [7.10.0](https://github.com/sanity-io/cli/compare/cli-v7.9.0...cli-v7.10.0)

_2026-07-17_

### Features

- declare application visibility from the CLI config ([#1541](https://github.com/sanity-io/cli/pull/1541)) ([cc06484](https://github.com/sanity-io/cli/commit/cc06484481b6586c40320836b311ea1395119c47))
- **organizations:** add commands for listing, creating, updating, and deleting organizations ([#762](https://github.com/sanity-io/cli/pull/762)) ([c2c56ac](https://github.com/sanity-io/cli/commit/c2c56ac5c156feeff535c8cd98375bfb4a7a8a78))
- **cli:** avoid interactive setup choices in unattended mode ([#1503](https://github.com/sanity-io/cli/pull/1503)) ([6690829](https://github.com/sanity-io/cli/commit/6690829a928d23e4979c6125561313a571f258f9))

  Choose login providers and package managers deterministically when possible, and return usage errors
  when a choice is required.

- **cli:** support unattended project creation ([#1503](https://github.com/sanity-io/cli/pull/1503)) ([6690829](https://github.com/sanity-io/cli/commit/6690829a928d23e4979c6125561313a571f258f9))

  Require organization flags when selection is ambiguous, validate dataset names as usage errors, and
  keep dataset creation JSON machine-readable.

- **cli:** support unattended mode for hook commands ([#1501](https://github.com/sanity-io/cli/pull/1501)) ([a7b1ad8](https://github.com/sanity-io/cli/commit/a7b1ad82b04e7a82aecb1d8b1b9397fb64089e80))

  Print webhook creation URLs instead of opening a browser, and require names when deletion or log
  selection would otherwise prompt.

### Bug Fixes

- **cli-core:** prevent silent SIGABRT (exit 134) in `sanity schemas deploy` and other one-shot studio worker commands ([#1554](https://github.com/sanity-io/cli/pull/1554)) ([9baab95](https://github.com/sanity-io/cli/commit/9baab9594e17ffa7a64a61871d09dbfcaf95b36e))

  With Vite 8, studio bundling runs through rolldown — a native addon with its own thread pool. The studio worker never closed its Vite server, and the main thread called `worker.terminate()` as soon as the worker posted its result, destroying the worker's event loop while rolldown's threads were still live. The next threadsafe-function call then aborted the whole process with no output (reliably on macOS, intermittently on Linux), affecting `schemas deploy`/`extract`/`validate`/`list`/`delete`, `graphql deploy`, `manifest extract`, and `deploy`.

  One-shot studio workers now close their Vite server (bounded by a timeout) before posting any message to the main thread, and the main thread never force-terminates them — settled workers are unref'd and tear down with the process. Errors thrown while loading the studio config (e.g. a broken `sanity.config.ts`) are serialized and posted after cleanup, so the real error surfaces instead of exit 134.

- **workbench:** forward app slug to the dev workbench ([#1537](https://github.com/sanity-io/cli/pull/1537)) ([a2e001c](https://github.com/sanity-io/cli/commit/a2e001c07cefdce2a2c51556a362f966a64c8073))
- **deps:** update sanity-tooling ([#1419](https://github.com/sanity-io/cli/pull/1419)) ([dfbab41](https://github.com/sanity-io/cli/commit/dfbab41b47d1942c59532e30c5e475b03e1dcabd))
- **deps:** update oclif-tooling ([#1523](https://github.com/sanity-io/cli/pull/1523)) ([4ad2f44](https://github.com/sanity-io/cli/commit/4ad2f44c60eb202b3e1fd24391612f5535219eee))
- **deps:** update dependency oxfmt to ^0.59.0 ([#1526](https://github.com/sanity-io/cli/pull/1526)) ([08212ac](https://github.com/sanity-io/cli/commit/08212ac9523f1d084cd13b9d2c43d200e7e8e619))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 1.5.0
    - @sanity/cli-core bumped to 2.5.0

## [7.9.0](https://github.com/sanity-io/cli/compare/cli-v7.8.0...cli-v7.9.0)

_2026-07-15_

### Features

- **workbench:** undeploy through the applications API ([#1472](https://github.com/sanity-io/cli/pull/1472)) ([6ddf505](https://github.com/sanity-io/cli/commit/6ddf505229ebc19169572d225385d9ed6f22f4cb))
- **deploy:** report workbench URLs on deploy and undeploy ([#1507](https://github.com/sanity-io/cli/pull/1507)) ([76b2a1e](https://github.com/sanity-io/cli/commit/76b2a1e9529699bf58cf469aaf489e8b14a27d0c))
- Allow boolean for reactCompiler config ([#1513](https://github.com/sanity-io/cli/pull/1513)) ([6a292b7](https://github.com/sanity-io/cli/commit/6a292b7dcca05137b7457f8dcd605f68aa76dac2))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 1.4.0
    - @sanity/cli-core bumped to 2.4.0
    - @sanity/cli-build bumped to 4.1.0

## [7.8.0](https://github.com/sanity-io/cli/compare/cli-v7.7.1...cli-v7.8.0)

_2026-07-13_

### Features

- **deploy:** report whether a deploy created a new application or updated an existing one (in the success output and via `target.action` in the dry-run/`--json` payload), and warn that redeploying without `deployment.appId` creates another application ([#1462](https://github.com/sanity-io/cli/pull/1462)) ([d388f76](https://github.com/sanity-io/cli/commit/d388f763cbacda2cdb42f8d547a80c95830f425d))
- **workbench:** deploy workbench apps to the Sanity app registry on `sanity deploy`, registering their interfaces (app view, views, services). Plain studios and coreApps are unaffected. ([#1442](https://github.com/sanity-io/cli/pull/1442)) ([a377fdb](https://github.com/sanity-io/cli/commit/a377fdb1e6c277311f97f632ac5fe76bc41f3904))
- **workbench:** send `isSingleton` on core-app create (`POST /applications`) when set, surface it in the deploy report and `--json`, and relay the API's rejection message on failure. ([#1455](https://github.com/sanity-io/cli/pull/1455)) ([7f83938](https://github.com/sanity-io/cli/commit/7f83938eed8055b3fa6f2c8faf6f17e5f48f9694))
- **workbench:** send studio workspaces (project, dataset, base path, title, icon) with workbench studio deploys, so the dashboard can surface them. ([#1453](https://github.com/sanity-io/cli/pull/1453)) ([fa1edf4](https://github.com/sanity-io/cli/commit/fa1edf4b13539e077880a7205e9b96d3252ae5d2))
- **test:** `cli-test` now contains `cli-core` mocks ([#1448](https://github.com/sanity-io/cli/pull/1448)) ([f5f5f81](https://github.com/sanity-io/cli/commit/f5f5f81753879908ac8043914ca8007adf505800))
- **undeploy:** add --dry-run flag ([#1470](https://github.com/sanity-io/cli/pull/1470)) ([f381c73](https://github.com/sanity-io/cli/commit/f381c73b29827f2f0c420a3dd9e9f53b082b4e8b))
- **undeploy:** add --json flag ([#1471](https://github.com/sanity-io/cli/pull/1471)) ([5300202](https://github.com/sanity-io/cli/commit/5300202566cce95c1892ce161f50e617dc714415))
- **deploy:** create workbench apps at a configured slug ([#1473](https://github.com/sanity-io/cli/pull/1473)) ([0d0ae06](https://github.com/sanity-io/cli/commit/0d0ae066a28b1225dcf88ee600facd43f1c17d25))

### Bug Fixes

- make projects list SANITY_INTERNAL_ENV-aware ([#1461](https://github.com/sanity-io/cli/pull/1461)) ([24081c3](https://github.com/sanity-io/cli/commit/24081c33f03cd7bde46e095bdaf06500f257f116))
- move compareDependencyVersions into cli-build ([#1466](https://github.com/sanity-io/cli/pull/1466)) ([f424cba](https://github.com/sanity-io/cli/commit/f424cba7c1c2de601ce1c7e1d062e3a8dba6745b))
- **deploy:** nest expose and config summaries in the dry-run report ([#1475](https://github.com/sanity-io/cli/pull/1475)) ([64e22e1](https://github.com/sanity-io/cli/commit/64e22e1280f763e31acbaa9e0ac28ca573c8dcb4))
- **project:** Ensure no dataset listing/create operations during `project create` in unattended mode with no dataset specified ([#1495](https://github.com/sanity-io/cli/pull/1495)) ([abece33](https://github.com/sanity-io/cli/commit/abece3331d0a91c59bbb9994dd8328c32af01ab6))
- **workbench:** rename the internal `installationConfig` field to `config`. ([#1456](https://github.com/sanity-io/cli/pull/1456)) ([62e8ad6](https://github.com/sanity-io/cli/commit/62e8ad66096ca6c840cfe7d960df2a91e9314e16))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/workbench-cli bumped to 1.3.0
    - @sanity/cli-build bumped to 4.0.0
    - @sanity/cli-core bumped to 2.3.0

## [7.7.1](https://github.com/sanity-io/cli/compare/cli-v7.7.0...cli-v7.7.1)

_2026-07-08_

### Bug Fixes

- **deploy:** carry the pending app's title in a dry-run plan's JSON target ([#1450](https://github.com/sanity-io/cli/pull/1450)) ([f4f6869](https://github.com/sanity-io/cli/commit/f4f6869674d6fc3c613df306fc76ab2418e8b3ea))
- **deploy:** report a failed `deploy --json` as a `{deployed: false}` JSON envelope ([#1449](https://github.com/sanity-io/cli/pull/1449)) ([ab64bab](https://github.com/sanity-io/cli/commit/ab64babbef675995dbda7248fcdb4e9d5327455a))
- **deploy:** carry the studio title in a dry-run plan's JSON target ([#1451](https://github.com/sanity-io/cli/pull/1451)) ([0fd77e0](https://github.com/sanity-io/cli/commit/0fd77e0d702d71c11a7ec168090fe7f26a1a3708))

## [7.7.0](https://github.com/sanity-io/cli/compare/cli-v7.6.0...cli-v7.7.0)

_2026-07-07_

### Features

- **deploy:** add a `--json` flag ([#1416](https://github.com/sanity-io/cli/pull/1416)) ([cba270a](https://github.com/sanity-io/cli/commit/cba270a578118027c5f08795c6e1a0fd58165847))

  `sanity deploy --json` emits the deploy result — or, with `--dry-run`, the deploy plan — as machine-readable JSON: the resolved target (id, title, and dashboard/studio URL), framework version, files, and any blocking problems. It's built from the same source as the human report so the two can't drift, and core apps now print their dashboard URL in the plan and success output like studios already did.

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 2.2.1

## [7.6.0](https://github.com/sanity-io/cli/compare/cli-v7.5.0...cli-v7.6.0)

_2026-07-07_

### Features

- **deploy:** add a `--dry-run` flag that reports whether a studio or app can be deployed, and the files a deploy would upload, without uploading or creating anything ([#1415](https://github.com/sanity-io/cli/pull/1415)) ([3848089](https://github.com/sanity-io/cli/commit/3848089387f2948ea948cb6c4d992e6aedbab09b))
- **workbench:** persist a media library's installation config on `sanity deploy` ([#1441](https://github.com/sanity-io/cli/pull/1441)) ([4cf600f](https://github.com/sanity-io/cli/commit/4cf600ff0bb862146831d0a37f6de0d3195bf412))
- **deploy:** name a new application or studio with `--title` (or `app.title` config for apps), enabling non-interactive coreApp creation ([#1436](https://github.com/sanity-io/cli/pull/1436)) ([aa4e106](https://github.com/sanity-io/cli/commit/aa4e10670bd5d8e88d229cde4f544d7cd1eaa1ac))
- **cli:** add `unstable_bundledDev` opt-in for Vite's experimental bundled dev mode ([#1413](https://github.com/sanity-io/cli/pull/1413)) ([37d1831](https://github.com/sanity-io/cli/commit/37d1831f8062535fbdf558f726f4f273822647fc))

  Set `unstable_bundledDev: true` in `sanity.cli.ts` to make `sanity dev` serve a bundled module graph (Vite's `experimental.bundledDev`) instead of individual ES modules. This can significantly speed up dev-server startup and full page reloads for large studios, while HMR stays instant. The regular unbundled dev server remains the default and is unchanged when the option is absent.

  Requires `vite@^8.1.3` — earlier 8.1.x releases ship a Rolldown codegen bug that crashes the bundled studio on startup. The option is unstable and may change or be removed while the underlying Vite feature is experimental.

- **workbench:** stamp the app's bus identity into its bundle ([#1438](https://github.com/sanity-io/cli/pull/1438)) ([9c7b6cb](https://github.com/sanity-io/cli/commit/9c7b6cb8ae5859a378e2af3c70731cc6a8cefc91))
- **workbench:** add `unstable_defineMediaLibrary` ([#1423](https://github.com/sanity-io/cli/pull/1423)) ([2c7c00c](https://github.com/sanity-io/cli/commit/2c7c00c5f1d0136b95b085db840764a07612f345))

  Declare the Sanity Media Library as a workbench app and define its installation config.

### Bug Fixes

- **init:** gate MCP setup on unattended mode rather than `--yes` alone, so a non-interactive `init` (including `--json`) configures MCP with defaults instead of blocking on its prompt ([#1421](https://github.com/sanity-io/cli/pull/1421)) ([a896651](https://github.com/sanity-io/cli/commit/a896651cf70513be4494a3bd5b6f13b2e33759c6))
- **workbench:** move the typed `isWorkbenchApp` to `@sanity/workbench-cli`, derived from the schema so it can't drift. `@sanity/cli-core` keeps a boolean `isWorkbenchApp` for compatibility. ([#1429](https://github.com/sanity-io/cli/pull/1429)) ([263bbf9](https://github.com/sanity-io/cli/commit/263bbf917da5de55c65f4b4a7d3215d87ed87b49))
- **deploy:** restructure core app deploy and extract shared deploy checks ([#1406](https://github.com/sanity-io/cli/pull/1406)) ([a414fca](https://github.com/sanity-io/cli/commit/a414fcaf4937e12ab468a40e9c02cac943c9e1d6))
- **deploy:** restructure studio deploy on the shared deploy checks ([#1407](https://github.com/sanity-io/cli/pull/1407)) ([bb18d26](https://github.com/sanity-io/cli/commit/bb18d2647e149f8e545bf139f28c1cbb6dd8937d))
- move internal build logic to cli-build package ([#1412](https://github.com/sanity-io/cli/pull/1412)) ([de6f30c](https://github.com/sanity-io/cli/commit/de6f30c9adcebecb6cdfd0510762ed1ca44d8fd1))
- **workbench:** thread views/services as one `exposes` bundle through the ([#1424](https://github.com/sanity-io/cli/pull/1424)) ([bebd59b](https://github.com/sanity-io/cli/commit/bebd59b0002c52355efa41eea473b1e02b8b930c))
  build/dev plumbing, so adding a declaration family no longer touches every hop

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 3.0.0
    - @sanity/workbench-cli bumped to 1.2.0
    - @sanity/cli-core bumped to 2.2.0

## [7.5.0](https://github.com/sanity-io/cli/compare/cli-v7.4.2...cli-v7.5.0)

_2026-07-01_

### Features

- use OAuth for authenticating MCP in `sanity init` for more clients ([#1403](https://github.com/sanity-io/cli/pull/1403)) ([b67bc0f](https://github.com/sanity-io/cli/commit/b67bc0f4fc594d9d7c336e63fee1d8094f668f8e))
- **sdk:** add readme, agents.md, and claude skill with docs links to app templates ([#1303](https://github.com/sanity-io/cli/pull/1303)) ([77d9845](https://github.com/sanity-io/cli/commit/77d9845263079ba018d99d627b1bcddf115a649d))

### Bug Fixes

- update Zed MCP settings object format ([#1393](https://github.com/sanity-io/cli/pull/1393)) ([65e9ebf](https://github.com/sanity-io/cli/commit/65e9ebfcedf7ff617c644cf382fdec4651260eb6))
- **deps:** unpin vite and bump to ^8.1.2 ([#1410](https://github.com/sanity-io/cli/pull/1410)) ([3801bd7](https://github.com/sanity-io/cli/commit/3801bd7ebc4aacf7f3e196b4dd73991f8a24d6b7))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 2.0.1
    - @sanity/cli-core bumped to 2.1.3
    - @sanity/workbench-cli bumped to 1.1.3

## [7.4.2](https://github.com/sanity-io/cli/compare/cli-v7.4.1...cli-v7.4.2)

_2026-06-30_

### Bug Fixes

- **deps:** pin vite to 8.1.0 to avoid broken 8.1.1 studio builds ([#1408](https://github.com/sanity-io/cli/pull/1408)) ([596baa7](https://github.com/sanity-io/cli/commit/596baa753d6479f2ca30318ca299aff3a0ad2aa8))
- move buildStaticFiles into cli-build, clean up exports ([#1397](https://github.com/sanity-io/cli/pull/1397)) ([def5e11](https://github.com/sanity-io/cli/commit/def5e11efbe0e7859a3e3b014d17b3e6425feb21))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 2.0.0
    - @sanity/cli-core bumped to 2.1.2
    - @sanity/workbench-cli bumped to 1.1.2

## [7.4.1](https://github.com/sanity-io/cli/compare/cli-v7.4.0...cli-v7.4.1)

_2026-06-29_

### Bug Fixes

- **mcp:** use oauth for codex cli config ([#1151](https://github.com/sanity-io/cli/pull/1151)) ([9f50d26](https://github.com/sanity-io/cli/commit/9f50d26933d4f777de08e023e4714e2367dcf282))
- move logic for getting env vars into cli-build package ([#1373](https://github.com/sanity-io/cli/pull/1373)) ([ae0c624](https://github.com/sanity-io/cli/commit/ae0c624454dad4594eee21ff76a92c162272708e))
- **workbench:** claim lock when developing workbench remote ([#1387](https://github.com/sanity-io/cli/pull/1387)) ([cb80a56](https://github.com/sanity-io/cli/commit/cb80a56b86d385ae2e0d57d0cfe10b7a993d8ee7))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 1.1.2
    - @sanity/workbench-cli bumped to 1.1.1

## [7.4.0](https://github.com/sanity-io/cli/compare/cli-v7.3.0...cli-v7.4.0)

_2026-06-23_

### Features

- **init:** promote page-builder template to production ([#1353](https://github.com/sanity-io/cli/pull/1353)) ([1a2cb3e](https://github.com/sanity-io/cli/commit/1a2cb3e569a41eb0d0133a7b9321859fb402decc))

### Bug Fixes

- **cli:** prevent `init` from crashing when an npm version lookup stalls ([#1331](https://github.com/sanity-io/cli/pull/1331)) ([ee2e0e7](https://github.com/sanity-io/cli/commit/ee2e0e777a1767dabc0f398c7fd76633ea9391a8))
- **deps:** update dependency @vercel/frameworks to v3.29.0 ([#1346](https://github.com/sanity-io/cli/pull/1346)) ([d0c96ec](https://github.com/sanity-io/cli/commit/d0c96ec0b825661962cad1e7e538754d6b26f097))
- **deps:** update oclif-tooling ([#1352](https://github.com/sanity-io/cli/pull/1352)) ([f5455ed](https://github.com/sanity-io/cli/commit/f5455ed3298b7b260d82939df808e65f9e3a1d28))
- **deps:** remove rolldown overrides now that vite 8.1.0 ships rolldown 1.1.2 ([#1356](https://github.com/sanity-io/cli/pull/1356)) ([d96cf4f](https://github.com/sanity-io/cli/commit/d96cf4f37648f82416b11753b85d9eba1c3e1742))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 1.1.1
    - @sanity/cli-core bumped to 2.1.1

## [7.3.0](https://github.com/sanity-io/cli/compare/cli-v7.2.3...cli-v7.3.0)

_2026-06-22_

### Features

- add sanity skills install command to allow manual skills install ([#1292](https://github.com/sanity-io/cli/pull/1292)) ([3a038eb](https://github.com/sanity-io/cli/commit/3a038eb088244499e5378098c6f5c55cb8525065))
- add workbench under unstable flags ([#907](https://github.com/sanity-io/cli/pull/907)) ([a2deacf](https://github.com/sanity-io/cli/commit/a2deacf2ed71783bb34927aca9d2b9b41c2f0f3d))

### Bug Fixes

- **deps:** update sanity-tooling to v17 ([#1349](https://github.com/sanity-io/cli/pull/1349)) ([0873d56](https://github.com/sanity-io/cli/commit/0873d56d58d2531f3e94cc76e9b1b1eb0f054ebc))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 1.1.0
    - @sanity/cli-core bumped to 2.1.0
    - @sanity/workbench-cli bumped to 1.1.0

## [7.2.3](https://github.com/sanity-io/cli/compare/cli-v7.2.2...cli-v7.2.3)

_2026-06-11_

### Bug Fixes

- **deps:** bump sanity monorepo packages to v6 ([#1258](https://github.com/sanity-io/cli/pull/1258)) ([72bde8f](https://github.com/sanity-io/cli/commit/72bde8f016ee958b8745e5f01d12b4c6149d6df1))

  Updates `@sanity/schema`, `@sanity/types`, `@sanity/codegen`, `@sanity/import`, and `@sanity/migrate` in `@sanity/cli`, and `@sanity/schema` and `@sanity/types` in `@sanity/cli-build`, to versions compatible with Sanity v6.

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 1.0.5

## [7.2.2](https://github.com/sanity-io/cli/compare/cli-v7.2.1...cli-v7.2.2)

_2026-06-11_

### Bug Fixes

- **cli-build:** emit vendor chunks in single vite build for auto-updates ([#1223](https://github.com/sanity-io/cli/pull/1223)) ([a59950f](https://github.com/sanity-io/cli/commit/a59950f8213a5f523270b990a0606ad073316d7a))

  Auto-updating studios and apps no longer run `vite.build` twice, roughly halving `sanity build` times. The vendor packages (`react`, `react-dom`, `styled-components`) are emitted as hashed browser-loadable ESM chunks by the same build that bundles the studio/app, and the import map in `index.html` is derived from the build output. The internal `buildVendorDependencies` helper is removed in favor of `resolveVendorBuildConfig` and a consolidated `autoUpdates` build option.

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 1.0.4

## [7.2.1](https://github.com/sanity-io/cli/compare/cli-v7.2.0...cli-v7.2.1)

_2026-06-10_

### Bug Fixes

- **deps:** Update react monorepo to ^19.2.7 ([#1245](https://github.com/sanity-io/cli/pull/1245)) ([73677fa](https://github.com/sanity-io/cli/commit/73677fafeabc2633bfb8e683fd36f8ade89022a6))
- **deps:** update sanity-tooling ([#1246](https://github.com/sanity-io/cli/pull/1246)) ([d695cf6](https://github.com/sanity-io/cli/commit/d695cf65d50ba948c63742ed7dd7c87b10a5b12f))
- **deps:** update @sanity/runtime-cli to v16 ([#1249](https://github.com/sanity-io/cli/pull/1249)) ([a730795](https://github.com/sanity-io/cli/commit/a7307954cd997f3b43c74b517052ee2fe34c1bfe))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 1.0.3

## [7.2.0](https://github.com/sanity-io/cli/compare/cli-v7.1.0...cli-v7.2.0)

_2026-06-10_

### Features

- install sanity-migration skill alongside sanity-best-practices ([#1242](https://github.com/sanity-io/cli/pull/1242)) ([f8bf902](https://github.com/sanity-io/cli/commit/f8bf9021f0e26aaf634bcf5ad18543c86290126e))

### Bug Fixes

- Allow MCP and skills auto-install in all interactive environments, not just production ([#1211](https://github.com/sanity-io/cli/pull/1211)) ([d29f441](https://github.com/sanity-io/cli/commit/d29f4411159692d8e29912272800c62fd26c0c2d))
- **init:** use `next-sanity@13` when adding Sanity to a Next.js project ([#1234](https://github.com/sanity-io/cli/pull/1234)) ([73eb7a2](https://github.com/sanity-io/cli/commit/73eb7a2a290a97c0c047cf5d84e6ce8c5ececf35))

  Next.js projects scaffolded with `sanity init` now install `next-sanity@13` instead of `next-sanity@12`, keeping new projects on the latest major (with Next.js 16 and React 19 support).

- move next js config after the mcp config ([#1235](https://github.com/sanity-io/cli/pull/1235)) ([58db902](https://github.com/sanity-io/cli/commit/58db90225765524609efed4158e67db7b153d341))
- don't treat ignored build scripts as failure during dep install ([#1237](https://github.com/sanity-io/cli/pull/1237)) ([eaaa4c3](https://github.com/sanity-io/cli/commit/eaaa4c3c1f5a86651623643ad9858a518d1b7c91))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 1.0.2

## [7.1.0](https://github.com/sanity-io/cli/compare/cli-v7.0.2...cli-v7.1.0)

_2026-06-08_

### Features

- **cli:** pass through reactStrictMode to let studio default take effect ([#1147](https://github.com/sanity-io/cli/pull/1147)) ([553ee70](https://github.com/sanity-io/cli/commit/553ee7059ea959bd2f8d5707908b899526a94084))

## [7.0.2](https://github.com/sanity-io/cli/compare/cli-v7.0.1...cli-v7.0.2)

_2026-06-04_

### Bug Fixes

- **deps:** update dependency dotenv to ^17.4.2 ([#1195](https://github.com/sanity-io/cli/pull/1195)) ([ad8b829](https://github.com/sanity-io/cli/commit/ad8b829d53aff4489a9a0de14061c1ecfec47778))
- **deps:** update dependency isomorphic-dompurify to ^2.36.0 ([#1196](https://github.com/sanity-io/cli/pull/1196)) ([df1415b](https://github.com/sanity-io/cli/commit/df1415bb1aefa51be1f91c570723a1db6484032e))
- **deps:** update dependency package-directory to ^8.2.0 ([#1197](https://github.com/sanity-io/cli/pull/1197)) ([98eecd7](https://github.com/sanity-io/cli/commit/98eecd7eec781fd7a8212d310d2f25e46a41fcc2))
- **deps:** update sanity-tooling to ^7.0.1 ([#1201](https://github.com/sanity-io/cli/pull/1201)) ([fdd0b87](https://github.com/sanity-io/cli/commit/fdd0b8797b42ea13b955cc4947b5583684addfa9))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 2.0.1

## [7.0.1](https://github.com/sanity-io/cli/compare/cli-v7.0.0...cli-v7.0.1)

_2026-06-04_

### Bug Fixes

- **deps:** update dependency nanoid to ^5.1.11 ([#1186](https://github.com/sanity-io/cli/pull/1186)) ([1017b0c](https://github.com/sanity-io/cli/commit/1017b0c53d31e41420b6e165b66f14fa84633e3b))
- **deps:** update dependency semver to ^7.8.1 ([#1187](https://github.com/sanity-io/cli/pull/1187)) ([d34c1e6](https://github.com/sanity-io/cli/commit/d34c1e62f9696f0bbd9cb7d86e32998ae17c2669))
- **deps:** update dependency skills to ^1.5.9 ([#1188](https://github.com/sanity-io/cli/pull/1188)) ([9bee1ae](https://github.com/sanity-io/cli/commit/9bee1aec26ca76f1a614907f92f042451be35f79))
- **deps:** update dependency tar to ^7.5.15 ([#1189](https://github.com/sanity-io/cli/pull/1189)) ([6ed4ec6](https://github.com/sanity-io/cli/commit/6ed4ec61378ac054d77f8cead424fadef9a2647d))
- **deps:** update dependency tar-stream to ^3.2.0 ([#1190](https://github.com/sanity-io/cli/pull/1190)) ([042366a](https://github.com/sanity-io/cli/commit/042366ab26d48164d08cd5bf75bdfc434c9d9e06))
- upgrade @sanity/migrate to v7.0.0 ([#1198](https://github.com/sanity-io/cli/pull/1198)) ([abebf07](https://github.com/sanity-io/cli/commit/abebf07bbbef6eda7f470733d35c7b44be2c1442))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 1.0.1

## [7.0.0](https://github.com/sanity-io/cli/compare/cli-v6.7.2...cli-v7.0.0)

_2026-06-04_

### ⚠ BREAKING CHANGES

- Upgrade to Vite v8, plugin-react to v6, vite-node to v6 ([#698](https://github.com/sanity-io/cli/pull/698)) ([8d77ae6](https://github.com/sanity-io/cli/commit/8d77ae6981f5b3986d19e928df28891f472baa03))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 1.0.0
    - @sanity/cli-core bumped to 2.0.0

## [6.7.2](https://github.com/sanity-io/cli/compare/cli-v6.7.1...cli-v6.7.2)

_2026-06-03_

### Bug Fixes

- ensure babel-plugin-react-compiler is a peer dependency ([#1175](https://github.com/sanity-io/cli/pull/1175)) ([d2de934](https://github.com/sanity-io/cli/commit/d2de934fa3bfbe3d82ca37ad9db3eae567677a4b))
- **deps:** update oclif-tooling ([#1161](https://github.com/sanity-io/cli/pull/1161)) ([b8bc554](https://github.com/sanity-io/cli/commit/b8bc55407d18517e64aba9e8553ddb1fd8316d16))
- **deps:** update sanity-tooling ([#1163](https://github.com/sanity-io/cli/pull/1163)) ([5313459](https://github.com/sanity-io/cli/commit/5313459399be83686d500d1fb3b1fc19483cebcd))
- **deps:** Update react monorepo to ^19.2.6 ([#1173](https://github.com/sanity-io/cli/pull/1173)) ([c847618](https://github.com/sanity-io/cli/commit/c8476184695ec6331abefd8dfb3f8ad2402d6e55))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 1.3.4
    - @sanity/cli-build bumped to 0.2.2

## [6.7.1](https://github.com/sanity-io/cli/compare/cli-v6.7.0...cli-v6.7.1)

_2026-06-02_

### Bug Fixes

- add missing changeset for `@sanity/cli-core` ([#1153](https://github.com/sanity-io/cli/pull/1153)) ([ef5b390](https://github.com/sanity-io/cli/commit/ef5b390a439ca8612584ce1c3c1f7d4dbab8172f))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 1.3.3
    - @sanity/cli-build bumped to 0.2.1

## [6.7.0](https://github.com/sanity-io/cli/compare/cli-v6.6.0...cli-v6.7.0)

_2026-06-02_

### Features

- Configure Sanity MCP and install the `sanity-best-practices` agent skill for detected AI editors in a single step during `sanity init`. Add `--no-skills` to opt out. ([#1079](https://github.com/sanity-io/cli/pull/1079)) ([3ffeda3](https://github.com/sanity-io/cli/commit/3ffeda3b69506958084fe40b1cf8ed5bcf7f29a7))
- **templates:** add page-builder template using @sanity/presets ([#1084](https://github.com/sanity-io/cli/pull/1084)) ([0c0fea4](https://github.com/sanity-io/cli/commit/0c0fea4b292d4c54ada57e3aab1425c76a0613b6))
- **dataset export:** add no-strict-asset-verification flag ([#1135](https://github.com/sanity-io/cli/pull/1135)) ([96f0646](https://github.com/sanity-io/cli/commit/96f06469a774b6ec8d21a41de3d0c6cba8f59558))

### Bug Fixes

- **mcp:** use oauth for claude code config ([#1118](https://github.com/sanity-io/cli/pull/1118)) ([7d2118d](https://github.com/sanity-io/cli/commit/7d2118d4509f4d0a7406b1e262d17f4b531d1d07))
- **cli:** move @sanity/ui to devDependencies ([#1105](https://github.com/sanity-io/cli/pull/1105)) ([b9185e6](https://github.com/sanity-io/cli/commit/b9185e6d4a2231cfc6f6f9397655c16c68c10aa6))
- **docs:** reject lookalike docs url hosts ([#1098](https://github.com/sanity-io/cli/pull/1098)) ([85980d2](https://github.com/sanity-io/cli/commit/85980d21912ef81dd8d2953c2a6c1439089452fd))
- Prevent listing lowercase env vars as included in JS bundle ([#1094](https://github.com/sanity-io/cli/pull/1094)) ([a4419d2](https://github.com/sanity-io/cli/commit/a4419d2f90c85e3ba49f86f1b6874eff1eab0894))
- update sanity cors add copy ([#1095](https://github.com/sanity-io/cli/pull/1095)) ([0c23d7d](https://github.com/sanity-io/cli/commit/0c23d7d290936b4aa37554539b9a3662155eb145))
- **deps:** update sanity-tooling ([#1114](https://github.com/sanity-io/cli/pull/1114)) ([9352799](https://github.com/sanity-io/cli/commit/9352799b195e2ae45012133799fe3d387363b671))
- **login:** allow ctrl-c to cancel browser login ([#1126](https://github.com/sanity-io/cli/pull/1126)) ([e5684b2](https://github.com/sanity-io/cli/commit/e5684b292a7f654b9e0981a7a32805caab71c6aa))
- Prevent buildStudio from running shouldAutoUpdate a second time ([#1092](https://github.com/sanity-io/cli/pull/1092)) ([3266303](https://github.com/sanity-io/cli/commit/32663033f74550b017c688a46d24c69d85f7f098))
- update @sanity/codegen to ^6.1.0 ([#1065](https://github.com/sanity-io/cli/pull/1065)) ([5b4d3c0](https://github.com/sanity-io/cli/commit/5b4d3c089fce9266552982808bb5f2457fd50cf8))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 0.2.0

## [6.6.0](https://github.com/sanity-io/cli/compare/cli-v6.5.3...cli-v6.6.0)

_2026-05-18_

### Features

- **login:** add token login ([#1082](https://github.com/sanity-io/cli/pull/1082)) ([5f93b50](https://github.com/sanity-io/cli/commit/5f93b505d8afd692dbfef23faf3061cd6dc2179b))

## [6.5.3](https://github.com/sanity-io/cli/compare/cli-v6.5.2...cli-v6.5.3)

_2026-05-13_

### Bug Fixes

- release to re-publish new cli-build package ([#1077](https://github.com/sanity-io/cli/pull/1077)) ([2fae51f](https://github.com/sanity-io/cli/commit/2fae51f7c06acdf5b5cb711cfdcfa36749b7ba97))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 0.1.1

## [6.5.2](https://github.com/sanity-io/cli/compare/cli-v6.5.1...cli-v6.5.2)

_2026-05-13_

### Bug Fixes

- split out build logic into a new package ([#1062](https://github.com/sanity-io/cli/pull/1062)) ([543223d](https://github.com/sanity-io/cli/commit/543223d697f252f020d6668fd39a56db03839148))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-build bumped to 0.1.0

## [6.5.1](https://github.com/sanity-io/cli/compare/cli-v6.5.0...cli-v6.5.1)

_2026-05-07_

### Bug Fixes

- Move getLocalPackageVersion to cli-core ([#1053](https://github.com/sanity-io/cli/pull/1053)) ([02eb330](https://github.com/sanity-io/cli/commit/02eb330c66e1ea14dcf72cd3fdbffec2d10b0b04))
- **deps:** update dependency @sanity/runtime-cli to v15 ([#1059](https://github.com/sanity-io/cli/pull/1059)) ([7ae960a](https://github.com/sanity-io/cli/commit/7ae960ab5350ce97013c924f5740930262fb4381))
- rename manifest types and share cache dir ([#1008](https://github.com/sanity-io/cli/pull/1008)) ([fa32892](https://github.com/sanity-io/cli/commit/fa328920d886bbdbe308a3b8548da05a17ca3708))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 1.3.2

## [6.5.0](https://github.com/sanity-io/cli/compare/cli-v6.4.0...cli-v6.5.0)

_2026-05-04_

### Features

- Auto-updating Studios now load CSS bundles from the module server alongside JS. ([#893](https://github.com/sanity-io/cli/pull/893)) ([9fc5e0f](https://github.com/sanity-io/cli/commit/9fc5e0f291345093fa917f7268edb1ea6070df6c))

### Bug Fixes

- **init:** respect --project and --dataset flags for app templates ([#1015](https://github.com/sanity-io/cli/pull/1015)) ([737ab0b](https://github.com/sanity-io/cli/commit/737ab0b3fdee054b76a4262635097637a1ebd6a2))
- **cli:** pass schemaExtraction config through to build ([#1002](https://github.com/sanity-io/cli/pull/1002)) ([2fd358f](https://github.com/sanity-io/cli/commit/2fd358fc52ed3e2c3b89e45796e4a6044e03cd4c))
- default to TypeScript in unattended mode for sanity init ([#1004](https://github.com/sanity-io/cli/pull/1004)) ([26f0fb5](https://github.com/sanity-io/cli/commit/26f0fb5774c142df2722ec3b4cd299e7419abf46))
- **deps:** update sanity-tooling ([#1024](https://github.com/sanity-io/cli/pull/1024)) ([c6d5501](https://github.com/sanity-io/cli/commit/c6d55011a5fe7120fb77703d364fbebbd9889550))
- **deps:** update sanity-tooling ([#1031](https://github.com/sanity-io/cli/pull/1031)) ([68e544f](https://github.com/sanity-io/cli/commit/68e544f02a6916ef6c873b6bb66e4ee129328a16))
- **deps:** update eslint-tooling ([#986](https://github.com/sanity-io/cli/pull/986)) ([252b784](https://github.com/sanity-io/cli/commit/252b784bac99491b90baa904b77fda9d044b3cfd))
- **cli:** replace preferred-pm with local implementation ([#984](https://github.com/sanity-io/cli/pull/984)) ([154e361](https://github.com/sanity-io/cli/commit/154e36116535fa9a6f6e8458aa919616f5d1b383))

## 6.4.0

### Minor Changes

- [#960](https://github.com/sanity-io/cli/pull/960) [`6045f96`](https://github.com/sanity-io/cli/commit/6045f960a610c0115def59631d7d04cb6fdeb1d2) Thanks [@drewlyton](https://github.com/drewlyton)! - Added MCP auto-configuration support for Antigravity, Cline CLI, Codex CLI, GitHub Copilot CLI, and MCPorter. Refactored editor detection to use dependency injection for improved testability and cross-platform reliability.

- [#954](https://github.com/sanity-io/cli/pull/954) [`696f8e0`](https://github.com/sanity-io/cli/commit/696f8e0ec18135187eaeb4b853ce0f33d086bca2) Thanks [@tzhelyazkova](https://github.com/tzhelyazkova)! - Add `--skip-content-releases` flag to `sanity datasets copy` for excluding content release documents from the target dataset.

- [#955](https://github.com/sanity-io/cli/pull/955) [`5701546`](https://github.com/sanity-io/cli/commit/570154675a4fa057177f4d915c2c56f1c5372878) Thanks [@mwritter](https://github.com/mwritter)! - use oauth config for mcp with cursor

- [#968](https://github.com/sanity-io/cli/pull/968) [`c88caf7`](https://github.com/sanity-io/cli/commit/c88caf7a77dc633370ce15d6e539612e53baa5d5) Thanks [@binoy14](https://github.com/binoy14)! - - Add project and dataset selection prompts to `sanity init` for app templates
  - Fix crash when selecting "no" for TypeScript on app templates, which only ship `.tsx` files

- [#980](https://github.com/sanity-io/cli/pull/980) [`80480af`](https://github.com/sanity-io/cli/commit/80480affbd0c40c093f7ffeb6add4a711b2dcff1) Thanks [@mttdnt](https://github.com/mttdnt)! - Show a runner-specific update command (npx, pnpm dlx, yarn dlx, bunx) in the update notification instead of a generic `npm update` when the CLI is invoked via one of those runners.

### Patch Changes

- [#948](https://github.com/sanity-io/cli/pull/948) [`a812f96`](https://github.com/sanity-io/cli/commit/a812f96b6445453c3dda259be2719ff1590dddcc) Thanks [@mttdnt](https://github.com/mttdnt)! - Show the correct update command based on whether the project depends on `sanity` or `@sanity/cli`

- [#947](https://github.com/sanity-io/cli/pull/947) [`1fa3954`](https://github.com/sanity-io/cli/commit/1fa3954c208eba569d821321240321960716051b) Thanks [@binoy14](https://github.com/binoy14)! - Fixed environment variable loading to include all variables from `.env` files, not just `SANITY_STUDIO_`/`SANITY_APP_` prefixed ones. Client bundle exposure remains restricted to prefixed variables only.

- [#959](https://github.com/sanity-io/cli/pull/959) [`ad287b6`](https://github.com/sanity-io/cli/commit/ad287b62a8e59380bf165634532238714b9bd8b7) Thanks [@binoy14](https://github.com/binoy14)! - improve schema extract error messages

- [#977](https://github.com/sanity-io/cli/pull/977) [`10db76f`](https://github.com/sanity-io/cli/commit/10db76fa8864014ff9b3b8d678ef6818740973b3) Thanks [@rexxars](https://github.com/rexxars)! - use sanity v5 compatible dependencies in shopify templates

## 6.3.2

### Patch Changes

- [#898](https://github.com/sanity-io/cli/pull/898) [`e4f2dd4`](https://github.com/sanity-io/cli/commit/e4f2dd4f30eb2a2714beafff5cd805025abc4146) Thanks [@binoy14](https://github.com/binoy14)! - Fixed init command to strip filename before counting nested folders when generating the relative import path for the embedded studio route file.

- [#923](https://github.com/sanity-io/cli/pull/923) [`6b1dfb4`](https://github.com/sanity-io/cli/commit/6b1dfb4d6c748ad2eeff088dbae879e1a0b0db2d) Thanks [@binoy14](https://github.com/binoy14)! - Default to the "production" dataset in unattended mode

- [#915](https://github.com/sanity-io/cli/pull/915) [`6b48e93`](https://github.com/sanity-io/cli/commit/6b48e93e249e85b117f1113d110aa3544264fb7a) Thanks [@mttdnt](https://github.com/mttdnt)! - Fixed telemetry events being silently dropped before consent resolves

- [#902](https://github.com/sanity-io/cli/pull/902) [`5b86d79`](https://github.com/sanity-io/cli/commit/5b86d7983642faa8d03425880c20641453d052eb) Thanks [@mttdnt](https://github.com/mttdnt)! - remove @sanity/telemetry as a peer dependency

- [#903](https://github.com/sanity-io/cli/pull/903) [`ed09f43`](https://github.com/sanity-io/cli/commit/ed09f43cfa107c903c1693bf98a741d991ced61a) Thanks [@binoy14](https://github.com/binoy14)! - Fixed init command unattended mode: respect `--no-git` flag to skip git initialization, pass `--missing` to dataset import to avoid errors when dataset already exists, and allow `--bare` mode without requiring `--output-path`.

- [#933](https://github.com/sanity-io/cli/pull/933) [`b181807`](https://github.com/sanity-io/cli/commit/b181807b18a202cd07bbf0a808fb3ce32b0a2d0b) Thanks [@renovate](https://github.com/apps/renovate)! - update sanity-tooling

- Updated dependencies [[`5b86d79`](https://github.com/sanity-io/cli/commit/5b86d7983642faa8d03425880c20641453d052eb)]:
  - @sanity/cli-core@1.3.1

## 6.3.1

### Patch Changes

- [#851](https://github.com/sanity-io/cli/pull/851) [`0cf739e`](https://github.com/sanity-io/cli/commit/0cf739e78417e8034d8bdadaa6a4e263b18f606b) Thanks [@binoy14](https://github.com/binoy14)! - deps: bump sanity-tooling

- [#855](https://github.com/sanity-io/cli/pull/855) [`d8f5b74`](https://github.com/sanity-io/cli/commit/d8f5b741553370b2cd8b8e58581ff91509153ddb) Thanks [@binoy14](https://github.com/binoy14)! - update deps to fix security warnings

- [#854](https://github.com/sanity-io/cli/pull/854) [`06f62f8`](https://github.com/sanity-io/cli/commit/06f62f807d8d21cac3a5a248d3b97dee660df8fd) Thanks [@binoy14](https://github.com/binoy14)! - use a version range for cli-core

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [6.3.0](https://github.com/sanity-io/cli/compare/cli-v6.2.1...cli-v6.3.0) (2026-03-30)

### Features

- **cli:** use app.title from config in SDK app HTML title ([#799](https://github.com/sanity-io/cli/issues/799)) ([cea0395](https://github.com/sanity-io/cli/commit/cea0395fa8f2e4b7f1cc13ac1fd4532d99b2af08))
- **deploy:** add --url flag and unattended mode support ([#760](https://github.com/sanity-io/cli/issues/760)) ([c440211](https://github.com/sanity-io/cli/commit/c44021166d75cdb7bb00d75ffc04165870e5ece3))
- upgrade eslint to v10 with dual v9/v10 support ([#823](https://github.com/sanity-io/cli/issues/823)) ([f3c9d9d](https://github.com/sanity-io/cli/commit/f3c9d9da4816f6300f8bb5d1fda6a00a2c58b95d))

### Bug Fixes

- **dataset:alias:** passing apiName over displayName to input validation ([#773](https://github.com/sanity-io/cli/issues/773)) ([747be46](https://github.com/sanity-io/cli/commit/747be4683e854f170dba858704d929927ee47c68))
- **deps:** update @sanity/telemetry to v0.9.0 ([#777](https://github.com/sanity-io/cli/issues/777)) ([fc44e3e](https://github.com/sanity-io/cli/commit/fc44e3e9fe6b6a750daa576b30e979c83622cdab))
- **deps:** update dependency @sanity/runtime-cli to ^14.7.2 ([#843](https://github.com/sanity-io/cli/issues/843)) ([e902217](https://github.com/sanity-io/cli/commit/e90221714d907b935d9334886bad25aa22612498))
- **deps:** update oclif-tooling ([#821](https://github.com/sanity-io/cli/issues/821)) ([3ee5f3f](https://github.com/sanity-io/cli/commit/3ee5f3ff05bb63278da638c0aa3f9218e7df0131))
- **deps:** update sanity-tooling ([#766](https://github.com/sanity-io/cli/issues/766)) ([f337c42](https://github.com/sanity-io/cli/commit/f337c420b9d32877ed22c39eef8ba5d2940a7310))
- **deps:** update sanity-tooling ([#787](https://github.com/sanity-io/cli/issues/787)) ([d553fb0](https://github.com/sanity-io/cli/commit/d553fb0c63b6e279be226342e9d6478b269a4a17))
- exclude test fixtures from npm published packages ([#834](https://github.com/sanity-io/cli/issues/834)) ([699f3f1](https://github.com/sanity-io/cli/commit/699f3f1506ca4491b06a96946bdd047e9eac64a7))
- **help:** resolve singular topic aliases with --help flag ([#792](https://github.com/sanity-io/cli/issues/792)) ([2ee676f](https://github.com/sanity-io/cli/commit/2ee676f3a1a1dc215887f09f8cb4c1ed5d47a5a1))
- **import:** prompt for dataset when not provided ([#783](https://github.com/sanity-io/cli/issues/783)) ([ceac4b7](https://github.com/sanity-io/cli/commit/ceac4b7c267428aa4a9e6298db06031df1bcf5bd))
- **init:** update outdated dependency versions for Next.js projects ([#817](https://github.com/sanity-io/cli/issues/817)) ([890fcf1](https://github.com/sanity-io/cli/commit/890fcf1a9ff5221d13c0c6ee5531ea1da67539d9))
- **login:** non-interactive login shows actionable error ([#767](https://github.com/sanity-io/cli/issues/767)) ([aa8b7c2](https://github.com/sanity-io/cli/commit/aa8b7c2ce3efe8576e3a270690581a08600da5f3))
- remove `--legacy-peer-deps` from npm install during init ([#833](https://github.com/sanity-io/cli/issues/833)) ([c9fcab5](https://github.com/sanity-io/cli/commit/c9fcab5f7665f90865773f673475e70f0d3ea959))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 1.3.0
  - devDependencies
    - @sanity/cli-test bumped to 0.3.0
    - @sanity/eslint-config-cli bumped to 1.1.0

## [6.2.1](https://github.com/sanity-io/cli/compare/cli-v6.2.0...cli-v6.2.1) (2026-03-24)

### Bug Fixes

- bump preferred-pm to v5 to resolve js-yaml prototype pollution ([#756](https://github.com/sanity-io/cli/issues/756)) ([34577da](https://github.com/sanity-io/cli/commit/34577da2b6d07747e07360a32556a261e32b7adb))
- **deps:** update oclif-tooling ([#764](https://github.com/sanity-io/cli/issues/764)) ([e81b18f](https://github.com/sanity-io/cli/commit/e81b18f6d96dce7799c0115d7979168364e3223c))
- **deps:** update sanity dependencies ([#758](https://github.com/sanity-io/cli/issues/758)) ([e093ac3](https://github.com/sanity-io/cli/commit/e093ac301d2dc9dbecc4fbb6c13eda293799186f))
- **import:** use stored CLI token instead of requiring --token flag ([#775](https://github.com/sanity-io/cli/issues/775)) ([353bea8](https://github.com/sanity-io/cli/commit/353bea88bd72b774837094098370136c1a7a9777))
- **telemetry:** scope consent cache by auth token ([#751](https://github.com/sanity-io/cli/issues/751)) ([86f3285](https://github.com/sanity-io/cli/commit/86f3285b6902fa61f15d85f340669d42efa7796f))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 1.2.1
  - devDependencies
    - @sanity/cli-test bumped to 0.2.7

## [6.2.0](https://github.com/sanity-io/cli/compare/cli-v6.1.8...cli-v6.2.0) (2026-03-19)

### Features

- **debug:** improve output format, allow running outside project ([#733](https://github.com/sanity-io/cli/issues/733)) ([f2f2e2f](https://github.com/sanity-io/cli/commit/f2f2e2f31c2bdebf3cb138074ed92b2c0979aa09))
- **init:** improve flags for the init command ([#729](https://github.com/sanity-io/cli/issues/729)) ([171ad3f](https://github.com/sanity-io/cli/commit/171ad3fda4b448892f719adef840c55786fcf7ef))

### Bug Fixes

- align on plural topic names, provide aliases for singular ([#714](https://github.com/sanity-io/cli/issues/714)) ([32f0884](https://github.com/sanity-io/cli/commit/32f0884d4c60672e00fe83449e8bad7dda1dfc38))
- deprecate `start` command (preview alias) ([#721](https://github.com/sanity-io/cli/issues/721)) ([cffaf22](https://github.com/sanity-io/cli/commit/cffaf221e366ddc985f7ee833fa6ff533d177a4e))
- **mcp:** use explicit mode for setupMCP during init ([#744](https://github.com/sanity-io/cli/issues/744)) ([e11f495](https://github.com/sanity-io/cli/commit/e11f49543cd5281434f0a0bff91d2badd3b32883))
- support non-interactive mode for app templates and fix isInteractive CI detection ([#735](https://github.com/sanity-io/cli/issues/735)) ([ff9f15f](https://github.com/sanity-io/cli/commit/ff9f15f3f7a599b3bb06dbd25117e2d865623123))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 1.2.0
  - devDependencies
    - @sanity/cli-test bumped to 0.2.6

## [6.1.8](https://github.com/sanity-io/cli/compare/cli-v6.1.7...cli-v6.1.8) (2026-03-18)

### Bug Fixes

- **deps:** update dependency @vercel/frameworks to v3.21.1 ([#709](https://github.com/sanity-io/cli/issues/709)) ([17fce97](https://github.com/sanity-io/cli/commit/17fce975d8338cedbd8157ec16c91e5f2683332e))
- **deps:** update dependency dotenv to ^17.3.1 ([#710](https://github.com/sanity-io/cli/issues/710)) ([a85db85](https://github.com/sanity-io/cli/commit/a85db857d30d03cf54b4952bb498cce2f5ff4b69))
- **deps:** update dependency nanoid to ^5.1.6 ([#705](https://github.com/sanity-io/cli/issues/705)) ([1f7a96d](https://github.com/sanity-io/cli/commit/1f7a96d097327fc74b1087ea440ac4f5fb0c240e))
- **deps:** update dependency tar to ^7.5.11 ([#706](https://github.com/sanity-io/cli/issues/706)) ([9b55d34](https://github.com/sanity-io/cli/commit/9b55d34f473658d38bf2c665172b9e3538fcb5da))
- **deps:** update dependency tar-fs to ^3.1.2 ([#707](https://github.com/sanity-io/cli/issues/707)) ([14d1ce3](https://github.com/sanity-io/cli/commit/14d1ce348ec284dfdb3246528b34e1321bf08b48))
- **deps:** update dependency tar-stream to ^3.1.8 ([#708](https://github.com/sanity-io/cli/issues/708)) ([6019bc4](https://github.com/sanity-io/cli/commit/6019bc41d8d94cefb0eaac6e93769d9d893a71d5))
- **deps:** update oclif-tooling ([#720](https://github.com/sanity-io/cli/issues/720)) ([e63ad1a](https://github.com/sanity-io/cli/commit/e63ad1a99604d0c0e906e5bd32e1b39eb10b7c95))
- **deps:** update sanity-tooling ([#716](https://github.com/sanity-io/cli/issues/716)) ([9c30109](https://github.com/sanity-io/cli/commit/9c30109edf13f8952754c6705b66bc149dfc65bf))
- **deps:** update sanity-tooling ([#727](https://github.com/sanity-io/cli/issues/727)) ([f8797a4](https://github.com/sanity-io/cli/commit/f8797a4786a1794219fd313b7ab4d9c52c22d7b3))
- load all env vars for schema extract ([#725](https://github.com/sanity-io/cli/issues/725)) ([67ee0a5](https://github.com/sanity-io/cli/commit/67ee0a5d25a7f01f3aebf7039407e43485aa0297))
- prevent duplicate deprecation warnings during `sanity deploy` ([#726](https://github.com/sanity-io/cli/issues/726)) ([7f70ba3](https://github.com/sanity-io/cli/commit/7f70ba3ed4ed537fea5968e0c39a402f6aa8c6a4))
- validate MCP tokens against Sanity API instead of MCP server ([#732](https://github.com/sanity-io/cli/issues/732)) ([5b573b8](https://github.com/sanity-io/cli/commit/5b573b885a194b8cee2682ee2a7782d217b164b2))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 1.1.3
  - devDependencies
    - @sanity/cli-test bumped to 0.2.5
    - @sanity/eslint-config-cli bumped to 1.0.1

## [6.1.7](https://github.com/sanity-io/cli/compare/cli-v6.1.6...cli-v6.1.7) (2026-03-16)

### Bug Fixes

- resolve vendor dependencies using node module resolution ([#691](https://github.com/sanity-io/cli/issues/691)) ([44b0e98](https://github.com/sanity-io/cli/commit/44b0e9866f2e742d91d95e42ed7ac93139b29d70))

## [6.1.6](https://github.com/sanity-io/cli/compare/cli-v6.1.5...cli-v6.1.6) (2026-03-16)

### Bug Fixes

- **deps:** update sanity-tooling ([#683](https://github.com/sanity-io/cli/issues/683)) ([aee2e6e](https://github.com/sanity-io/cli/commit/aee2e6e8395e0584b7233fe37b41dba954fff7e0))
- getCliClient() token not passed through ([#688](https://github.com/sanity-io/cli/issues/688)) ([15c6b7d](https://github.com/sanity-io/cli/commit/15c6b7d3c40ac1f2975c1e09befd9a308612f012))
- schema extract path always appends `schema.json` ([#686](https://github.com/sanity-io/cli/issues/686)) ([daa0013](https://github.com/sanity-io/cli/commit/daa0013cf6ff2836976be840b67d75036cfce9d6))

## [6.1.5](https://github.com/sanity-io/cli/compare/cli-v6.1.4...cli-v6.1.5) (2026-03-14)

### Bug Fixes

- allow running `sanity debug` outside of project context ([#678](https://github.com/sanity-io/cli/issues/678)) ([0110989](https://github.com/sanity-io/cli/commit/01109892fd3ff6de03a6a2778ad0aad613dbbdba))
- **cli:** send extracted `ManifestSchemaType[]` to `/schemas` endpoint ([#680](https://github.com/sanity-io/cli/issues/680)) ([2afef5a](https://github.com/sanity-io/cli/commit/2afef5abda6f897a582c1b9ba224346acb42b2a9))

## [6.1.4](https://github.com/sanity-io/cli/compare/cli-v6.1.3...cli-v6.1.4) (2026-03-13)

### Bug Fixes

- **deps:** update oclif-tooling ([#651](https://github.com/sanity-io/cli/issues/651)) ([f807f1d](https://github.com/sanity-io/cli/commit/f807f1dc351e4657debf86c00c5537b014391feb))
- tsconfig paths not respected in the sanity config ([#669](https://github.com/sanity-io/cli/issues/669)) ([7ecf06b](https://github.com/sanity-io/cli/commit/7ecf06b61781f449081a618c70203d2223b6e47c))
- validate auth token before MCP token creation ([#667](https://github.com/sanity-io/cli/issues/667)) ([fd0d4e7](https://github.com/sanity-io/cli/commit/fd0d4e78616667120e6cd2ae498352f928c47c1d))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 1.1.2
  - devDependencies
    - @sanity/cli-test bumped to 0.2.4

## [6.1.3](https://github.com/sanity-io/cli/compare/cli-v6.1.2...cli-v6.1.3) (2026-03-13)

### Bug Fixes

- use non-deprecated `--project-id` flag for dataset import during init ([#661](https://github.com/sanity-io/cli/issues/661)) ([0b660b9](https://github.com/sanity-io/cli/commit/0b660b97c197bd07e5210700ffbacfa43af94e00))

## [6.1.2](https://github.com/sanity-io/cli/compare/cli-v6.1.1...cli-v6.1.2) (2026-03-13)

### Bug Fixes

- bump react+react-dom to latest on new installs ([#658](https://github.com/sanity-io/cli/issues/658)) ([87b733f](https://github.com/sanity-io/cli/commit/87b733ffb3922d4d492e569918b6087e302f39e9))
- resolve react-dom/server and @sanity/ui from studio workDir ([#657](https://github.com/sanity-io/cli/issues/657)) ([ce07d42](https://github.com/sanity-io/cli/commit/ce07d42e67acd906a3b585c4a62c031ea6c53bee))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 1.1.1
  - devDependencies
    - @sanity/cli-test bumped to 0.2.3

## [6.1.1](https://github.com/sanity-io/cli/compare/cli-v6.1.0...cli-v6.1.1) (2026-03-13)

### Bug Fixes

- lazy-load icon resolver to avoid pulling in @sanity/ui at import time ([#636](https://github.com/sanity-io/cli/issues/636)) ([e2a6c6d](https://github.com/sanity-io/cli/commit/e2a6c6d5c430002a3effaf3fc822e3c8e070970c))

## [6.1.0](https://github.com/sanity-io/cli/compare/cli-v6.0.0...cli-v6.1.0) (2026-03-12)

### Features

- **mcp:** improve mcp setup process ([#630](https://github.com/sanity-io/cli/issues/630)) ([27d8ba8](https://github.com/sanity-io/cli/commit/27d8ba86a8f506c8a56773fb65438ef6d33aae38))

### Bug Fixes

- don't treat user aborts as telemetry errors ([#624](https://github.com/sanity-io/cli/issues/624)) ([6cc7682](https://github.com/sanity-io/cli/commit/6cc7682030a7dea9dfb9a80aa691a2cfb52444b9))
- hide `sanity start` alias from help text ([#620](https://github.com/sanity-io/cli/issues/620)) ([2447f63](https://github.com/sanity-io/cli/commit/2447f63595d2781c39a2c5ecb29abefdecda215b))
- **init:** duplicate default dataset help text ([#627](https://github.com/sanity-io/cli/issues/627)) ([9cba643](https://github.com/sanity-io/cli/commit/9cba643428b42b3ec6a67f54ac181bb381844047))
- mock getUserConfig in telemetry test and update debug namespace ([#631](https://github.com/sanity-io/cli/issues/631)) ([2f03a4c](https://github.com/sanity-io/cli/commit/2f03a4c797d8f4110b03a1d19f9ad18a63a2bcd5))
- simplify git config retrieval, reduce dependencies ([#616](https://github.com/sanity-io/cli/issues/616)) ([b258394](https://github.com/sanity-io/cli/commit/b25839459c9a602d3937c2d85f7117ec884b8835))
- vite version showing as null in dev/preview output ([349e7c9](https://github.com/sanity-io/cli/commit/349e7c9ee06d0d5129625ae6b2030ac7faf9006c))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 1.1.0
  - devDependencies
    - @sanity/cli-test bumped to 0.2.2

## [6.0.0](https://github.com/sanity-io/cli/compare/cli-v5.14.1...cli-v6.0.0) (2026-03-11)

### ⚠ BREAKING CHANGES

- A small number of commands produce tabular output where v5 produces line-separated lists. Scripts that parse command output (e.g., tab-splitting to produce CSV-like data from users list) could be affected. In the future we will support --json for easier parsing
- We removed some internal cli types. If your project relied on them, you might see build issues.
- Some command output format changes

### Features

- A small number of commands produce tabular output where v5 produces line-separated lists. Scripts that parse command output (e.g., tab-splitting to produce CSV-like data from users list) could be affected. In the future we will support --json for easier parsing ([7515453](https://github.com/sanity-io/cli/commit/751545332ae7713964c81fd1f7e95bfb46a244f5))
- Dataset embeddings configuration commands — New dataset embeddings commands to configure embeddings for datasets. ([7515453](https://github.com/sanity-io/cli/commit/751545332ae7713964c81fd1f7e95bfb46a244f5))
- Global --project-id and --dataset flags — Run commands outside a project directory without needing a sanity.cli.ts config. ([#548](https://github.com/sanity-io/cli/issues/548), [#500](https://github.com/sanity-io/cli/issues/500), [#558](https://github.com/sanity-io/cli/issues/558)) ([7515453](https://github.com/sanity-io/cli/commit/751545332ae7713964c81fd1f7e95bfb46a244f5))
- Non-interactive environment detection — Prompts detect CI/pipeline environments automatically, preventing hangs in automated workflows. ([#470](https://github.com/sanity-io/cli/issues/470)) ([7515453](https://github.com/sanity-io/cli/commit/751545332ae7713964c81fd1f7e95bfb46a244f5))
- SDK templates are ESM by default — New SDK projects created via sanity init use ESM. ([#576](https://github.com/sanity-io/cli/issues/576)) ([7515453](https://github.com/sanity-io/cli/commit/751545332ae7713964c81fd1f7e95bfb46a244f5))
- Some command output format changes ([7515453](https://github.com/sanity-io/cli/commit/751545332ae7713964c81fd1f7e95bfb46a244f5))
- We removed some internal cli types. If your project relied on them, you might see build issues. ([7515453](https://github.com/sanity-io/cli/commit/751545332ae7713964c81fd1f7e95bfb46a244f5))

### Bug Fixes

- Boolean flags no longer get confused with commands that have positional arguments. ([7515453](https://github.com/sanity-io/cli/commit/751545332ae7713964c81fd1f7e95bfb46a244f5))
- Extract manifest and deploy schemas on deploy. ([#563](https://github.com/sanity-io/cli/issues/563)) ([7515453](https://github.com/sanity-io/cli/commit/751545332ae7713964c81fd1f7e95bfb46a244f5))
- Fix inverted CORS guard in bootstrapRemoteTemplate. ([#547](https://github.com/sanity-io/cli/issues/547)) ([7515453](https://github.com/sanity-io/cli/commit/751545332ae7713964c81fd1f7e95bfb46a244f5))
- GraphQL and certain commands now support vite aliases. ([7515453](https://github.com/sanity-io/cli/commit/751545332ae7713964c81fd1f7e95bfb46a244f5))
- Strict flag parsing. Unknown flags now produce an error and halt execution rather than being silently ignored. For example, passing --datset foo (a typo) previously had no effect; it now returns an error. ([7515453](https://github.com/sanity-io/cli/commit/751545332ae7713964c81fd1f7e95bfb46a244f5))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-core bumped to 1.0.1
  - devDependencies
    - @sanity/cli-test bumped to 0.2.1

## [5.14.1](https://github.com/sanity-io/sanity/compare/v5.14.0...v5.14.1) (2026-03-10)

**Note:** Version bump only for package @sanity/cli

## [5.14.0](https://github.com/sanity-io/sanity/compare/v5.13.0...v5.14.0) (2026-03-10)

**Note:** Version bump only for package @sanity/cli

## [5.13.0](https://github.com/sanity-io/sanity/compare/v5.12.0...v5.13.0) (2026-03-03)

### Features

- **cli:** upgrade blueprints doctor and plan ([#12258](https://github.com/sanity-io/sanity/issues/12258)) ([64d162e](https://github.com/sanity-io/sanity/commit/64d162ee2832b4ef2ee72779c8c390a44f9cfbde)) by Taylor Beseda (tbeseda@gmail.com)

## [5.12.0](https://github.com/sanity-io/sanity/compare/v5.11.0...v5.12.0) (2026-02-24)

### Features

- **cli:** add Gemini, Codex and Copilot CLIs to MCP configure ([#12194](https://github.com/sanity-io/sanity/issues/12194)) ([093e716](https://github.com/sanity-io/sanity/commit/093e7165e77bce80e11e59e7a98f58524d363e43)) by James Woods (jwwoods01@gmail.com)
- **cli:** upgrade blueprints commands ([#12226](https://github.com/sanity-io/sanity/issues/12226)) ([245a07f](https://github.com/sanity-io/sanity/commit/245a07ff585caf4c63536c47f7dd468c5c01205a)) by Taylor Beseda (tbeseda@gmail.com)

## [5.11.0](https://github.com/sanity-io/sanity/compare/v5.10.0...v5.11.0) (2026-02-19)

**Note:** Version bump only for package @sanity/cli

## [5.10.0](https://github.com/sanity-io/sanity/compare/v5.9.0...v5.10.0) (2026-02-17)

**Note:** Version bump only for package @sanity/cli

## [5.9.0](https://github.com/sanity-io/sanity/compare/v5.8.1...v5.9.0) (2026-02-10)

### Features

- **cli:** add schema extraction to dev and build commands ([#11761](https://github.com/sanity-io/sanity/issues/11761)) ([c3a4cb1](https://github.com/sanity-io/sanity/commit/c3a4cb19e11147ba91a832420fed13504e8b58a4)) by Kristoffer Brabrand (kristoffer@brabrand.no)

### Bug Fixes

- update readLocalBlueprint signature ([#12097](https://github.com/sanity-io/sanity/issues/12097)) ([7a16694](https://github.com/sanity-io/sanity/commit/7a166946ce61e278eff9e83328a98aaf74b249b9)) by Simon MacDonald (simon.macdonald@gmail.com)

### Reverts

- rollback v5.9.0 version bump ([#12139](https://github.com/sanity-io/sanity/issues/12139)) ([4195d26](https://github.com/sanity-io/sanity/commit/4195d269f400347fb16765400842f765eb1625ec)) by Bjørge Næss (bjoerge@gmail.com)

## [5.8.1](https://github.com/sanity-io/sanity/compare/v5.8.0...v5.8.1) (2026-02-05)

### Bug Fixes

- **deps:** update dependency @sanity/template-validator to ^2.4.5 ([#12076](https://github.com/sanity-io/sanity/issues/12076)) ([6da793e](https://github.com/sanity-io/sanity/commit/6da793e90e421abeea39533dde344295c8b52ebf)) by renovate[bot] (29139614+renovate[bot]@users.noreply.github.com)
- **deps:** update dependency @sanity/template-validator to v3 ([#12092](https://github.com/sanity-io/sanity/issues/12092)) ([d889072](https://github.com/sanity-io/sanity/commit/d88907264bf0ac667a89097299c41c83a257b12e)) by renovate[bot] (29139614+renovate[bot]@users.noreply.github.com)

## [5.8.0](https://github.com/sanity-io/sanity/compare/v5.7.0...v5.8.0) (2026-02-03)

### Features

- **cli:** add typegen to dev and build commands ([#11957](https://github.com/sanity-io/sanity/issues/11957)) ([dc6baae](https://github.com/sanity-io/sanity/commit/dc6baaed2d132e3d1fd020f0871d929fb9a34a5c)) by Kristoffer Brabrand (kristoffer@brabrand.no)
- **cli:** add watch mode for typegen generate command ([#11867](https://github.com/sanity-io/sanity/issues/11867)) ([c22e65e](https://github.com/sanity-io/sanity/commit/c22e65eb958f98c47e2cdfc028618aa2fe512760)) by Kristoffer Brabrand (kristoffer@brabrand.no)

## [5.7.0](https://github.com/sanity-io/sanity/compare/v5.6.0...v5.7.0) (2026-01-27)

### Bug Fixes

- **cli:** pass CLI project ID to runtime-cli if set, upgrade runtime-cli ([#11971](https://github.com/sanity-io/sanity/issues/11971)) ([539bf4a](https://github.com/sanity-io/sanity/commit/539bf4aca764cab92e0a0241a78eb599844f7d26)) by Espen Hovlandsdal (espen@hovlandsdal.com)

## [5.6.0](https://github.com/sanity-io/sanity/compare/v5.5.0...v5.6.0) (2026-01-22)

### Bug Fixes

- **deps:** Update babel monorepo to ^7.28.6 ([#11876](https://github.com/sanity-io/sanity/issues/11876)) ([c86d4fb](https://github.com/sanity-io/sanity/commit/c86d4fb25421e864811dd09eae520d7d7d54a50f)) by renovate[bot] (29139614+renovate[bot]@users.noreply.github.com)
- **test:** symlink in monorepo deps after installing ([#11905](https://github.com/sanity-io/sanity/issues/11905)) ([2b9d06b](https://github.com/sanity-io/sanity/commit/2b9d06bb967b1250a7ed6dab6a81a02c1f713c84)) by Kristoffer Brabrand (kristoffer@brabrand.no)

## [5.5.0](https://github.com/sanity-io/sanity/compare/v5.4.0...v5.5.0) (2026-01-19)

### Features

- **cli:** allow configuring schemaExtraction in sanity.cli.ts ([#11824](https://github.com/sanity-io/sanity/issues/11824)) ([6fd624b](https://github.com/sanity-io/sanity/commit/6fd624bc580db4886fa23a087774034fc8f49bd5)) by Kristoffer Brabrand (kristoffer@brabrand.no)

## [5.4.0](https://github.com/sanity-io/sanity/compare/v5.3.1...v5.4.0) (2026-01-15)

**Note:** Version bump only for package @sanity/cli

## [5.3.1](https://github.com/sanity-io/sanity/compare/v5.3.0...v5.3.1) (2026-01-14)

**Note:** Version bump only for package @sanity/cli

## [5.3.0](https://github.com/sanity-io/sanity/compare/v5.2.0...v5.3.0) (2026-01-13)

### Features

- **cli:** add mcp configuration support for zed and opencode ([#11747](https://github.com/sanity-io/sanity/issues/11747)) ([30121a5](https://github.com/sanity-io/sanity/commit/30121a5fe05f02f7588932a0327dfc848d7c0c1e)) by James Woods (jwwoods01@gmail.com)
- GRO-4157 dynamic mcp init prompt ([#11555](https://github.com/sanity-io/sanity/issues/11555)) ([e6f4485](https://github.com/sanity-io/sanity/commit/e6f4485432679942aa53155363c97b73d77aceda)) by Matthew Ritter (matthew.ritter@sanity.io)
- **typegen:** add ArrayOf utility type for inline object array members ([#11698](https://github.com/sanity-io/sanity/issues/11698)) ([895b404](https://github.com/sanity-io/sanity/commit/895b404899446c0dec5c5e130cefaa645fccde3e)) by Kristoffer Brabrand (kristoffer@brabrand.no)

### Bug Fixes

- **linter:** enforce no unnecessary boolean literal comparisons ([#11734](https://github.com/sanity-io/sanity/issues/11734)) ([94462ad](https://github.com/sanity-io/sanity/commit/94462ad1f55c5a809f030ab21db5148bf921726b)) by Cody Olsen (81981+stipsan@users.noreply.github.com)
- **vitest:** migrate Date, Worker, and Observer mocking to v4 API ([#11754](https://github.com/sanity-io/sanity/issues/11754)) ([20caed1](https://github.com/sanity-io/sanity/commit/20caed10d7531f82167354623799371e580449be)) by Copilot (198982749+Copilot@users.noreply.github.com)

## [5.2.0](https://github.com/sanity-io/sanity/compare/v5.1.0...v5.2.0) (2026-01-07)

### Bug Fixes

- **cli:** update init output docs command text ([#10074](https://github.com/sanity-io/sanity/issues/10074)) ([ad1c6bd](https://github.com/sanity-io/sanity/commit/ad1c6bd7065820824e333395194c7a486a9a06a3)) by Mark Michon (mark.michon@sanity.io)

## [5.1.0](https://github.com/sanity-io/sanity/compare/v5.0.1...v5.1.0) (2025-12-22)

**Note:** Version bump only for package @sanity/cli

## [5.0.1](https://github.com/sanity-io/sanity/compare/v5.0.0...v5.0.1) (2025-12-17)

**Note:** Version bump only for package @sanity/cli

## [5.0.0](https://github.com/sanity-io/sanity/compare/v4.22.0...v5.0.0) (2025-12-16)

### ⚠ BREAKING CHANGES

- **typegen:** return same case when generating types (#11330)

### Features

- **typegen:** memoizations, refactoring add improved progress reporting ([#10294](https://github.com/sanity-io/sanity/issues/10294)) ([5d6ac17](https://github.com/sanity-io/sanity/commit/5d6ac171739442c4db418eed8176d1845cb8181a)), closes [#8950](https://github.com/sanity-io/sanity/issues/8950) by Kristoffer Brabrand (kristoffer@brabrand.no)
- **typegen:** return same case when generating types ([#11330](https://github.com/sanity-io/sanity/issues/11330)) ([0402647](https://github.com/sanity-io/sanity/commit/0402647eb06a4dde3d1c93ebf70192c47ee52e36)) by Sindre Gulseth (sgulseth@gmail.com)

## [4.22.0](https://github.com/sanity-io/sanity/compare/v4.21.1...v4.22.0) (2025-12-16)

### Features

- update mcp configured prompt text ([#11514](https://github.com/sanity-io/sanity/issues/11514)) ([b595fee](https://github.com/sanity-io/sanity/commit/b595fee91a0f780b99ab0adaa593839df30f6cf7)) by Matthew Ritter (matthew.ritter@sanity.io)

### Bug Fixes

- **cli:** telemetry in MCP commands ([#11487](https://github.com/sanity-io/sanity/issues/11487)) ([9e805d6](https://github.com/sanity-io/sanity/commit/9e805d64ae4e7f36c4bdc6632789cfd7aedab6a8)) by James Woods (jwwoods01@gmail.com)
- **cli:** update runtime commands ([#11513](https://github.com/sanity-io/sanity/issues/11513)) ([6f9ae4f](https://github.com/sanity-io/sanity/commit/6f9ae4f90456f5b592363aba4c188b24f3d38d4c)) by Taylor Beseda (tbeseda@gmail.com)

## [4.21.1](https://github.com/sanity-io/sanity/compare/v4.21.0...v4.21.1) (2025-12-11)

### Bug Fixes

- **cli:** blueprints doctor does not require existing blueprint config ([#11444](https://github.com/sanity-io/sanity/issues/11444)) ([b8d9a94](https://github.com/sanity-io/sanity/commit/b8d9a94e4b142aa2860b7ce0e928f3c7c72a257e)) by Taylor Beseda (tbeseda@gmail.com)
- mcp cli wording ([#11457](https://github.com/sanity-io/sanity/issues/11457)) ([2aa0766](https://github.com/sanity-io/sanity/commit/2aa0766f7c5ad5f57c39a10525584489283a3a1f)) by James Woods (jwwoods01@gmail.com)

## [4.21.0](https://github.com/sanity-io/sanity/compare/v4.20.3...v4.21.0) (2025-12-09)

### Features

- setup mcp on sanity init and add mcp add command to cli ([#11409](https://github.com/sanity-io/sanity/issues/11409)) ([4752fb1](https://github.com/sanity-io/sanity/commit/4752fb174ad862817d40e0eeba07074fa62d3801)) by James Woods (jwwoods01@gmail.com)
- setup mcp on sanity init and add mcp add command to cli ([#11434](https://github.com/sanity-io/sanity/issues/11434)) ([e27bea7](https://github.com/sanity-io/sanity/commit/e27bea79c96cd743931f1d52cf9ceed52dd88f88)) by James Woods (jwwoods01@gmail.com)
- Update runtime-cli to v12 ([#11410](https://github.com/sanity-io/sanity/issues/11410)) ([3fea96a](https://github.com/sanity-io/sanity/commit/3fea96acee0a8e5ccdd2c63a78eaa7fb273e39e0)) by Dave Sewell (snocorp@gmail.com)

### Bug Fixes

- **deps:** update dependency get-it to ^8.7.0 ([#11395](https://github.com/sanity-io/sanity/issues/11395)) ([5f4487a](https://github.com/sanity-io/sanity/commit/5f4487aff99167094b2d1ea91058a45771198833)) by renovate[bot] (29139614+renovate[bot]@users.noreply.github.com)
- **deps:** update dependency groq-js to ^1.23.0 ([#11429](https://github.com/sanity-io/sanity/issues/11429)) ([b100ba4](https://github.com/sanity-io/sanity/commit/b100ba48cf49f31c0230c92095450aa0690e7d4b)) by renovate[bot] (29139614+renovate[bot]@users.noreply.github.com)

## [4.20.3](https://github.com/sanity-io/sanity/compare/v4.20.2...v4.20.3) (2025-12-04)

### Bug Fixes

- **deps:** Update react monorepo to ^19.2.1 ([#11389](https://github.com/sanity-io/sanity/issues/11389)) ([ad157b1](https://github.com/sanity-io/sanity/commit/ad157b1e393f997d9c0dacdd964781169a95d2de)) by renovate[bot] (29139614+renovate[bot]@users.noreply.github.com)

## [4.20.2](https://github.com/sanity-io/sanity/compare/v4.20.1...v4.20.2) (2025-12-04)

**Note:** Version bump only for package @sanity/cli

## [4.20.1](https://github.com/sanity-io/sanity/compare/v4.20.0...v4.20.1) (2025-12-03)

### Bug Fixes

- **deps:** update dependency groq-js to ^1.22.0 ([#11366](https://github.com/sanity-io/sanity/issues/11366)) ([6976b77](https://github.com/sanity-io/sanity/commit/6976b77295f0959abc588fe24dbd45e246d4b217)) by renovate[bot] (29139614+renovate[bot]@users.noreply.github.com)
- ERR_REQUIRE_CYCLE_MODULE on older node, and windows resolve regression ([#11385](https://github.com/sanity-io/sanity/issues/11385)) ([bfaa1c7](https://github.com/sanity-io/sanity/commit/bfaa1c7710e4d0c2f422689ca107a7f84c37c763)) by Cody Olsen (81981+stipsan@users.noreply.github.com)

## [4.20.0](https://github.com/sanity-io/sanity/compare/v4.19.0...v4.20.0) (2025-12-02)

**Note:** Version bump only for package @sanity/cli

## [4.19.0](https://github.com/sanity-io/sanity/compare/v4.18.0...v4.19.0) (2025-11-25)

### Features

- **cli:** add typegen configuration through cli config ([#11135](https://github.com/sanity-io/sanity/issues/11135)) ([cfd2d9c](https://github.com/sanity-io/sanity/commit/cfd2d9c26870a7dbfebfef97ac575507f7a0edbe)) by Kristoffer Brabrand (kristoffer@brabrand.no)

## [4.18.0](https://github.com/sanity-io/sanity/compare/v4.17.0...v4.18.0) (2025-11-21)

### Bug Fixes

- **deps:** update dependency groq-js to ^1.21.0 ([#11216](https://github.com/sanity-io/sanity/issues/11216)) ([fc8f483](https://github.com/sanity-io/sanity/commit/fc8f4832c1a80162bdc54a229f66c3af911a3d21)) by renovate[bot] (29139614+renovate[bot]@users.noreply.github.com)

## [4.17.0](https://github.com/sanity-io/sanity/compare/v4.16.0...v4.17.0) (2025-11-20)

### Bug Fixes

- **actions:** `onComplete` considered harmful, use local state instead ([#11199](https://github.com/sanity-io/sanity/issues/11199)) ([461f54d](https://github.com/sanity-io/sanity/commit/461f54d62f50ee96cc959ea97c023dbbda9d048e)) by Cody Olsen (81981+stipsan@users.noreply.github.com)

## [4.16.0](https://github.com/sanity-io/sanity/compare/v4.15.0...v4.16.0) (2025-11-18)

### Features

- allow configuring sanity CLI config in testing ([#11133](https://github.com/sanity-io/sanity/issues/11133)) ([dd909ce](https://github.com/sanity-io/sanity/commit/dd909ce127696298e35a4810ed2c6cad9e4ffe40)) by Kristoffer Brabrand (kristoffer@brabrand.no)

### Bug Fixes

- **deps:** Update babel monorepo to ^7.28.5 ([#11181](https://github.com/sanity-io/sanity/issues/11181)) ([08d6e66](https://github.com/sanity-io/sanity/commit/08d6e66c0aa5cc7103da8e734c4bb151d9b0a179)) by renovate[bot] (29139614+renovate[bot]@users.noreply.github.com)
- **deps:** upgrade react compiler to v1 ([#10834](https://github.com/sanity-io/sanity/issues/10834)) ([2573cb1](https://github.com/sanity-io/sanity/commit/2573cb15c224c762636500b339d0c2701aad1e68)) by Cody Olsen (81981+stipsan@users.noreply.github.com)
- **functions:** support host flag in functions dev ([#11118](https://github.com/sanity-io/sanity/issues/11118)) ([9588b8b](https://github.com/sanity-io/sanity/commit/9588b8b805bdf4c1d911e7700be2f476a88a2f12)) by Simon MacDonald (simon.macdonald@gmail.com)

## [4.15.0](https://github.com/sanity-io/sanity/compare/v4.14.2...v4.15.0) (2025-11-11)

### Bug Fixes

- **typegen:** allow generating types to absolute path ([#7620](https://github.com/sanity-io/sanity/issues/7620)) ([#11081](https://github.com/sanity-io/sanity/issues/11081)) ([f8b4e87](https://github.com/sanity-io/sanity/commit/f8b4e87fdb54a8d294a7ffc754cf5f662adfdaab)) by Kristoffer Brabrand (kristoffer@brabrand.no)

### Reverts

- **deps:** add patch-package as direct dependency ([#11085](https://github.com/sanity-io/sanity/issues/11085)) ([#11086](https://github.com/sanity-io/sanity/issues/11086)) ([45a5dbf](https://github.com/sanity-io/sanity/commit/45a5dbf56a174884032b212e4dc5b61cba1acb31)) by Bjørge Næss (bjoerge@gmail.com)

## [4.14.2](https://github.com/sanity-io/sanity/compare/v4.14.1...v4.14.2) (2025-11-07)

### Bug Fixes

- **cli:** disable dynamic-import when running cli from local source ([#11078](https://github.com/sanity-io/sanity/issues/11078)) ([a30a092](https://github.com/sanity-io/sanity/commit/a30a0923467591cf1c57638d0e370bbbd0856d06)) by Kristoffer Brabrand (kristoffer@brabrand.no)
- **deps:** add patch-package as direct dependency ([#11085](https://github.com/sanity-io/sanity/issues/11085)) ([3a6536c](https://github.com/sanity-io/sanity/commit/3a6536ca7c5fc64daec42057dc56a06c14cd74e2)) by Bjørge Næss (bjoerge@gmail.com)

## [4.14.1](https://github.com/sanity-io/sanity/compare/v4.14.0...v4.14.1) (2025-11-06)

**Note:** Version bump only for package @sanity/cli

## [4.14.0](https://github.com/sanity-io/sanity/compare/v4.13.0...v4.14.0) (2025-11-06)

### Bug Fixes

- **cli:** add new function test flag ([#11007](https://github.com/sanity-io/sanity/issues/11007)) ([22bd071](https://github.com/sanity-io/sanity/commit/22bd07126984e872f3fd3817f54c52a0da1114e9)) by Simon MacDonald (simon.macdonald@gmail.com)
- **deps:** add `@babel/parser`, an implicit dep of `recast` ([#11042](https://github.com/sanity-io/sanity/issues/11042)) ([bc08d28](https://github.com/sanity-io/sanity/commit/bc08d286f2cf618152dd483765df70304a120155)) by Cody Olsen (81981+stipsan@users.noreply.github.com)
- **deps:** update dependency @sanity/client to ^7.12.1 ([#11029](https://github.com/sanity-io/sanity/issues/11029)) ([df2aa67](https://github.com/sanity-io/sanity/commit/df2aa672f39c9a847e4102f1f0e18d240e1aa808)) by renovate[bot] (29139614+renovate[bot]@users.noreply.github.com)

## [4.13.0](https://github.com/sanity-io/sanity/compare/v4.12.0...v4.13.0) (2025-11-03)

### Features

- Add shopify domain to shopify template ([#10983](https://github.com/sanity-io/sanity/issues/10983)) ([6138bda](https://github.com/sanity-io/sanity/commit/6138bda22905993b66b678d23d2ced43db23e060)) by Indrek Kärner (152283155+indrekkarner@users.noreply.github.com)
- **cli/blueprints:** doctor command ([#10987](https://github.com/sanity-io/sanity/issues/10987)) ([7485f28](https://github.com/sanity-io/sanity/commit/7485f28d37a3b8dddd8b8f07b404fcbf3cbf0f33)) by Taylor Beseda (tbeseda@gmail.com)

### Bug Fixes

- **deps:** catalog vitest, jsdom add overrides ([a54467e](https://github.com/sanity-io/sanity/commit/a54467e2e5a2b6cd0fceb46b37f3143577cb45bc)) by Bjørge Næss (bjoerge@gmail.com)
- use www for sanity website urls ([#10994](https://github.com/sanity-io/sanity/issues/10994)) ([de66f58](https://github.com/sanity-io/sanity/commit/de66f58229ed3999cd2c193cac6df48aa3046e58)) by Bjørge Næss (bjoerge@gmail.com)

## [4.12.0](https://github.com/sanity-io/sanity/compare/v4.11.0...v4.12.0) (2025-10-28)

**Note:** Version bump only for package @sanity/cli

## [4.11.0](https://github.com/sanity-io/sanity/compare/v4.10.3...v4.11.0) (2025-10-21)

### Bug Fixes

- **cli:** pipe stderr when installing dependencies ([#10839](https://github.com/sanity-io/sanity/issues/10839)) ([704a357](https://github.com/sanity-io/sanity/commit/704a357fc0c0e172fc9f4c5c44e5ed275e4895fe)) by Bjørge Næss (bjoerge@gmail.com)
- **deps:** update dependency groq-js to ^1.20.0 ([#10852](https://github.com/sanity-io/sanity/issues/10852)) ([ae0f0c7](https://github.com/sanity-io/sanity/commit/ae0f0c78f89281b48f0dec0340ae55acf51c768b)) by renovate[bot] (29139614+renovate[bot]@users.noreply.github.com)

## [4.10.3](https://github.com/sanity-io/sanity/compare/v4.10.2...v4.10.3) (2025-10-14)

### Bug Fixes

- **deps:** update dependency @sanity/client to ^7.12.0 ([#10802](https://github.com/sanity-io/sanity/issues/10802)) ([391127a](https://github.com/sanity-io/sanity/commit/391127adf802b946deba689f64099cb4ee306e61))

## [4.10.2](https://github.com/sanity-io/sanity/compare/v4.10.1...v4.10.2) (2025-09-30)

**Note:** Version bump only for package @sanity/cli

## [4.10.1](https://github.com/sanity-io/sanity/compare/v4.10.0...v4.10.1) (2025-09-25)

### Bug Fixes

- **deps:** update dependency groq-js to ^1.19.0 ([#10751](https://github.com/sanity-io/sanity/issues/10751)) ([0e61cf3](https://github.com/sanity-io/sanity/commit/0e61cf345b61c49a2408c40210e60aa165ea8a97))

## [4.10.0](https://github.com/sanity-io/sanity/compare/v4.9.0...v4.10.0) (2025-09-23)

### Bug Fixes

- **deps:** update dependency @sanity/client to ^7.11.2 ([#10667](https://github.com/sanity-io/sanity/issues/10667)) ([3d3ea0d](https://github.com/sanity-io/sanity/commit/3d3ea0df4bad43af82ae6b10f0c2ca6c7270bfeb))
- use generated react compiler typings ([#10672](https://github.com/sanity-io/sanity/issues/10672)) ([ac6c9a0](https://github.com/sanity-io/sanity/commit/ac6c9a09559c4ae33929f63f4379c73efec0f3f8))

## [4.9.0](https://github.com/sanity-io/sanity/compare/v4.8.1...v4.9.0) (2025-09-16)

### Features

- **cli:** Add delta flags to functions test command ([#10607](https://github.com/sanity-io/sanity/issues/10607)) ([166f7af](https://github.com/sanity-io/sanity/commit/166f7afc022c20a0e773256f238ab26d9e85d050))
- **init:** update next.js init template to next-sanity v11 ([#10610](https://github.com/sanity-io/sanity/issues/10610)) ([bd3d363](https://github.com/sanity-io/sanity/commit/bd3d3638612c4c605173390df495036a2a01fab6))

## [4.8.1](https://github.com/sanity-io/sanity/compare/v4.8.0...v4.8.1) (2025-09-10)

**Note:** Version bump only for package @sanity/cli

## [4.8.0](https://github.com/sanity-io/sanity/compare/v4.7.0...v4.8.0) (2025-09-10)

### Bug Fixes

- **deps:** Update babel monorepo to ^7.28.4 ([#10601](https://github.com/sanity-io/sanity/issues/10601)) ([cd6611a](https://github.com/sanity-io/sanity/commit/cd6611a87fc6f003434bb72629effd31f21a0ab2))
- **deps:** update dependency @sanity/client to ^7.11.1 ([#10593](https://github.com/sanity-io/sanity/issues/10593)) ([96d3546](https://github.com/sanity-io/sanity/commit/96d35461db9de547e7ddd3d8987501ae41f9423d))

## [4.7.0](https://github.com/sanity-io/sanity/compare/v4.6.1...v4.7.0) (2025-09-09)

### Features

- **cli:** Add & update docstrings to AppConfig type ([#10514](https://github.com/sanity-io/sanity/issues/10514)) ([5be6ca4](https://github.com/sanity-io/sanity/commit/5be6ca438fccdd1ac2a57444bcde7b3ff937afb8))

### Bug Fixes

- **cli:** warn if engine requirements not met ([#10461](https://github.com/sanity-io/sanity/issues/10461)) ([739e913](https://github.com/sanity-io/sanity/commit/739e9135ded8b6f9b0be4e5d1bf36a531944a249))
- **deps:** update dependency @sanity/client to ^7.11.0 ([#10518](https://github.com/sanity-io/sanity/issues/10518)) ([5cfeba6](https://github.com/sanity-io/sanity/commit/5cfeba6b5d7f03c566740298ca4661c1066cc6aa))
- **deps:** update dependency groq-js to ^1.18.0 ([#10576](https://github.com/sanity-io/sanity/issues/10576)) ([176527f](https://github.com/sanity-io/sanity/commit/176527ff1aa281cb7a890e9abe00185a60263f2a))

## [4.6.1](https://github.com/sanity-io/sanity/compare/v4.6.0...v4.6.1) (2025-09-02)

### Bug Fixes

- **deps:** update dependency @sanity/client to ^7.10.0 ([#10465](https://github.com/sanity-io/sanity/issues/10465)) ([62103ca](https://github.com/sanity-io/sanity/commit/62103ca0e384f49317a8c25cdb578ca5895fbb1a))

## [4.6.0](https://github.com/sanity-io/sanity/compare/v4.5.0...v4.6.0) (2025-08-26)

### Features

- support new Function document change events (`create`, `delete`, `update`) and filters (`includeDrafts` and `includeAllVersions`) ([#10413](https://github.com/sanity-io/sanity/issues/10413)) ([1835683](https://github.com/sanity-io/sanity/commit/1835683189abcfa49ffb06a4144ee59cf3ea16a1))

### Bug Fixes

- **deps:** update dependency @sanity/client to ^7.9.0 ([#10412](https://github.com/sanity-io/sanity/issues/10412)) ([392f5dc](https://github.com/sanity-io/sanity/commit/392f5dc710fd1184709b268a4cc40b6af2e37162))

## [4.5.0](https://github.com/sanity-io/sanity/compare/v4.4.1...v4.5.0) (2025-08-19)

### Bug Fixes

- **deps:** Update babel monorepo to ^7.28.3 ([#10301](https://github.com/sanity-io/sanity/issues/10301)) ([cb6718b](https://github.com/sanity-io/sanity/commit/cb6718b8ef05a003336aa0ac7bf42d092d8205ae))

## [4.4.1](https://github.com/sanity-io/sanity/compare/v4.4.0...v4.4.1) (2025-08-14)

### Bug Fixes

- allow v20 in node engines ([#10290](https://github.com/sanity-io/sanity/issues/10290)) ([73150e9](https://github.com/sanity-io/sanity/commit/73150e9befde5cb531279c9b206a08682df3ff38))

## [4.4.0](https://github.com/sanity-io/sanity/compare/v4.3.0...v4.4.0) (2025-08-13)

### Bug Fixes

- **cli:** env vars not loading in sanity.cli when using vite callback ([#10186](https://github.com/sanity-io/sanity/issues/10186)) ([42122dc](https://github.com/sanity-io/sanity/commit/42122dc31534e8057a42cfc3c16cea46752346ac))
- update engines to require node >=22.12.0 ([#10227](https://github.com/sanity-io/sanity/issues/10227)) ([c1b9fe2](https://github.com/sanity-io/sanity/commit/c1b9fe2b70ccbb9ff4bce0845dfaad25cafcd35a))

## [4.3.0](https://github.com/sanity-io/sanity/compare/v4.2.0...v4.3.0) (2025-08-05)

### Bug Fixes

- **cli:** Add missing flag to blueprints add example ([#10089](https://github.com/sanity-io/sanity/issues/10089)) ([10c001a](https://github.com/sanity-io/sanity/commit/10c001aa5e394ddd17d7e7914760978594058e66))
- **cli:** remove workspace version specifier ([#10109](https://github.com/sanity-io/sanity/issues/10109)) ([6a84ff7](https://github.com/sanity-io/sanity/commit/6a84ff7593f5b03b466770efb8fa1869adb112e5))
- **deps:** update dependency @sanity/client to ^7.8.2 ([#10181](https://github.com/sanity-io/sanity/issues/10181)) ([f63be89](https://github.com/sanity-io/sanity/commit/f63be89404282e45a64b18acc2dee7585bd3dcf1))

## [4.2.0](https://github.com/sanity-io/sanity/compare/v4.1.1...v4.2.0) (2025-07-29)

### Features

- **cli:** add openapi command group with list and get subcommands ([#9924](https://github.com/sanity-io/sanity/issues/9924)) ([9fa20e9](https://github.com/sanity-io/sanity/commit/9fa20e91afb911b5d913af08677fa87f86e6b143))

### Bug Fixes

- **deps:** Update babel monorepo ([#10045](https://github.com/sanity-io/sanity/issues/10045)) ([a47ceea](https://github.com/sanity-io/sanity/commit/a47ceea64da2afd82133a16008cdfdb7890af782))
- **deps:** update dependency @sanity/client to ^7.8.1 ([#10066](https://github.com/sanity-io/sanity/issues/10066)) ([4e0d1c5](https://github.com/sanity-io/sanity/commit/4e0d1c53856b2e6bf6c61b3609fa8ba6fcd011dc))
- **deps:** update dependency groq-js to ^1.17.3 ([#10069](https://github.com/sanity-io/sanity/issues/10069)) ([d74c4fb](https://github.com/sanity-io/sanity/commit/d74c4fb87eeae2bd18cd99a5df725c8469b8f8e7))
- **deps:** update dependency next-sanity to v10 ([#9998](https://github.com/sanity-io/sanity/issues/9998)) ([226ab14](https://github.com/sanity-io/sanity/commit/226ab1460f763c89507401a38f59f005d7fbcfde))
- **functions:** update help docs ([#10070](https://github.com/sanity-io/sanity/issues/10070)) ([02e95dd](https://github.com/sanity-io/sanity/commit/02e95dd0061fadfa312ee840e1cc715dcdd49397))

## [4.1.1](https://github.com/sanity-io/sanity/compare/v4.1.0...v4.1.1) (2025-07-22)

**Note:** Version bump only for package @sanity/cli

## [4.1.0](https://github.com/sanity-io/sanity/compare/v4.0.1...v4.1.0) (2025-07-21)

### Bug Fixes

- **deps:** update dependency @sanity/client to ^7.8.0 ([#9974](https://github.com/sanity-io/sanity/issues/9974)) ([abca37f](https://github.com/sanity-io/sanity/commit/abca37f07db11a1b97c53e6718f293542237a1ca))
- **deps:** update dependency groq-js to ^1.17.2 ([#10020](https://github.com/sanity-io/sanity/issues/10020)) ([1c2dcb0](https://github.com/sanity-io/sanity/commit/1c2dcb096a8874e72bbc35e4a9fb7e1de7526eb0))

## [4.0.1](https://github.com/sanity-io/sanity/compare/v4.0.0...v4.0.1) (2025-07-16)

**Note:** Version bump only for package @sanity/cli

## [4.0.0](https://github.com/sanity-io/sanity/compare/v3.99.0...v4.0.0) (2025-07-14)

### ⚠ BREAKING CHANGES

- remove node 18, make base 20 (#9804)

### Features

- **cli): feat(cli:** add docs search and read commands ([#9910](https://github.com/sanity-io/sanity/issues/9910)) ([d2742dd](https://github.com/sanity-io/sanity/commit/d2742dd38013c3f5516ba15886471f0b89d786b8))

### Bug Fixes

- remove node 18, make base 20 ([#9804](https://github.com/sanity-io/sanity/issues/9804)) ([8fa2157](https://github.com/sanity-io/sanity/commit/8fa2157bf7d5f1390f0e1663cb32bb1ffd361188))

## [3.99.0](https://github.com/sanity-io/sanity/compare/v3.98.1...v3.99.0) (2025-07-11)

### Bug Fixes

- **cli:** add document-id flag to functions test ([#9944](https://github.com/sanity-io/sanity/issues/9944)) ([b9e7fcd](https://github.com/sanity-io/sanity/commit/b9e7fcd9c017a2051b09e299e1d21ad1cb7eb37b))

## <small>3.98.1 (2025-07-09)</small>

- test: remove flag from cli token tests (#9925) ([6b4088a](https://github.com/sanity-io/sanity/commit/6b4088a)), closes [#9925](https://github.com/sanity-io/sanity/issues/9925)
- test(cli): update to use pnpm to install instead of npm (#9929) ([ebba8b0](https://github.com/sanity-io/sanity/commit/ebba8b0)), closes [#9929](https://github.com/sanity-io/sanity/issues/9929)

## [3.98.0](https://github.com/sanity-io/sanity/compare/v3.97.1...v3.98.0) (2025-07-07)

**Note:** Version bump only for package @sanity/cli

## [3.97.1](https://github.com/sanity-io/sanity/compare/v3.97.0...v3.97.1) (2025-07-04)

**Note:** Version bump only for package @sanity/cli

## [3.97.0](https://github.com/sanity-io/sanity/compare/v3.96.0...v3.97.0) (2025-07-04)

### Features

- **cli:** add --project-id as alias of --project to init ([#9799](https://github.com/sanity-io/sanity/issues/9799)) ([af00ad2](https://github.com/sanity-io/sanity/commit/af00ad21343f9b93da1890c8d2be6c627726fd1f)) by Rune Botten (rbotten@gmail.com)
- **cli:** add `sanity projects create` command ([#9830](https://github.com/sanity-io/sanity/issues/9830)) ([af20bbf](https://github.com/sanity-io/sanity/commit/af20bbf4af983f60e1a57c1a8c01ba2a7a90b597)) by Rune Botten (rbotten@gmail.com)
- **cli:** add API tokens management commands ([#9821](https://github.com/sanity-io/sanity/issues/9821)) ([6494f59](https://github.com/sanity-io/sanity/commit/6494f59c505e9bafa69a01db09c1f0ebf4c93a62)) by Rune Botten (rbotten@gmail.com)

### Bug Fixes

- add with user token option to functions test command ([#9881](https://github.com/sanity-io/sanity/issues/9881)) ([fd2aa4c](https://github.com/sanity-io/sanity/commit/fd2aa4c9d25018ba66ada5b13d1e51b0d6f0a0dd)) by Simon MacDonald (simon.macdonald@gmail.com)

## [3.96.0](https://github.com/sanity-io/sanity/compare/v3.95.0...v3.96.0) (2025-07-02)

### Bug Fixes

- **deps:** update dependency get-it to ^8.6.10 ([#9859](https://github.com/sanity-io/sanity/issues/9859)) ([3185e41](https://github.com/sanity-io/sanity/commit/3185e41f4a4044e3de78a6ffae81c20e008465a4)) by renovate[bot] (29139614+renovate[bot]@users.noreply.github.com)
- Update runtime-cli dependency ([#9857](https://github.com/sanity-io/sanity/issues/9857)) ([45cf8f0](https://github.com/sanity-io/sanity/commit/45cf8f05a7cd81b5be7a3fce6a23b04e4928cb2d)) by Simon MacDonald (simon.macdonald@gmail.com)

## [3.95.0](https://github.com/sanity-io/sanity/compare/v3.94.2...v3.95.0) (2025-06-25)

**Note:** Version bump only for package @sanity/cli

## [3.94.2](https://github.com/sanity-io/sanity/compare/v3.94.1...v3.94.2) (2025-06-24)

**Note:** Version bump only for package @sanity/cli

## [3.94.1](https://github.com/sanity-io/sanity/compare/v3.94.0...v3.94.1) (2025-06-24)

### Bug Fixes

- **cli:** init unattended mode ([#9481](https://github.com/sanity-io/sanity/issues/9481)) ([feb8c15](https://github.com/sanity-io/sanity/commit/feb8c151ebdf4cae01e5f126936fe68238b02f41)) by Rune Botten (rbotten@gmail.com)

## [3.94.0](https://github.com/sanity-io/sanity/compare/v3.93.0...v3.94.0) (2025-06-24)

### Bug Fixes

- **deps:** update dependency groq-js to ^1.17.1 ([#9766](https://github.com/sanity-io/sanity/issues/9766)) ([f915231](https://github.com/sanity-io/sanity/commit/f915231339443a233f4ff981dc7632dc8a0106aa)) by renovate[bot] (29139614+renovate[bot]@users.noreply.github.com)
- stop publishing src folders to npm ([#9744](https://github.com/sanity-io/sanity/issues/9744)) ([e9296c1](https://github.com/sanity-io/sanity/commit/e9296c12d1c68ea912a309a6bfe6cb752172ba07)) by Cody Olsen (81981+stipsan@users.noreply.github.com)

## [3.93.0](https://github.com/sanity-io/sanity/compare/v3.92.0...v3.93.0) (2025-06-17)

### Features

- **cli:** Improve guidance after SDK app init ([#9640](https://github.com/sanity-io/sanity/issues/9640)) ([52ea1d6](https://github.com/sanity-io/sanity/commit/52ea1d6df9f4ada9eb472d1cea718ac5aedbc929)) by Cole Peters (cole@colepeters.com)
- **cli:** report error cause after catching CLI error ([b137973](https://github.com/sanity-io/sanity/commit/b1379735325373d96a7a11ad05ac2a91648b8979)) by Ash (ash@sanity.io)
- **cli:** update runtime-cli and enable example flag ([#9652](https://github.com/sanity-io/sanity/issues/9652)) ([2daf089](https://github.com/sanity-io/sanity/commit/2daf089745f2556d35f0380279d441ee6d10c92b)) by Taylor Beseda (tbeseda@gmail.com)

### Bug Fixes

- **deps:** Update babel monorepo ([#9690](https://github.com/sanity-io/sanity/issues/9690)) ([6d52330](https://github.com/sanity-io/sanity/commit/6d523302ffa0232653baacde84bbf6244953f599)) by renovate[bot] (29139614+renovate[bot]@users.noreply.github.com)
- **deps:** update dependency @sanity/client to ^7.6.0 ([#9649](https://github.com/sanity-io/sanity/issues/9649)) ([e41e814](https://github.com/sanity-io/sanity/commit/e41e8140d2de74151228f535181d368407aa9111)) by renovate[bot] (29139614+renovate[bot]@users.noreply.github.com)
- update link to join community ([#9646](https://github.com/sanity-io/sanity/issues/9646)) ([608e0a2](https://github.com/sanity-io/sanity/commit/608e0a2db57391a57fe16cd1b79818ff46ac5811)) by Bjørge Næss (bjoerge@gmail.com)

## [3.92.0](https://github.com/sanity-io/sanity/compare/v3.91.0...v3.92.0) (2025-06-10)

### Features

- **cli:** update React and friends for Studios created via init ([#9576](https://github.com/sanity-io/sanity/issues/9576)) ([0ebfbfe](https://github.com/sanity-io/sanity/commit/0ebfbfe4f5313141b38f7092ff198d564d1eb328)) by Bjørge Næss (bjoerge@gmail.com)

### Bug Fixes

- **cli:** do not create projects with undefined organizations ([#9548](https://github.com/sanity-io/sanity/issues/9548)) ([3717582](https://github.com/sanity-io/sanity/commit/37175828033f8c6a7e3302fa5e39d8a19b35c11a)) by Carolina Gonzalez (carolina@sanity.io)
- **deps:** update dependency @sanity/client to ^7.4.1 ([#9563](https://github.com/sanity-io/sanity/issues/9563)) ([28995c1](https://github.com/sanity-io/sanity/commit/28995c11d7e920467e50116a5be97f215ab85fd2)) by renovate[bot] (29139614+renovate[bot]@users.noreply.github.com)
- **deps:** update dependency @sanity/client to ^7.5.0 ([#9591](https://github.com/sanity-io/sanity/issues/9591)) ([f33154b](https://github.com/sanity-io/sanity/commit/f33154ba7336299ee0969a0a8db5bf106c3a7825)) by renovate[bot] (29139614+renovate[bot]@users.noreply.github.com)
- DevEx improvements when using functions cli commands ([#9595](https://github.com/sanity-io/sanity/issues/9595)) ([844b3d4](https://github.com/sanity-io/sanity/commit/844b3d4b3a0cbfe1020b0815d67100a62f1841e1)) by Simon MacDonald (simon.macdonald@gmail.com)
- speedup `sanity dev` by warming up the entry file ([#9567](https://github.com/sanity-io/sanity/issues/9567)) ([10dc15d](https://github.com/sanity-io/sanity/commit/10dc15df6a2d86515f53d3950dafb8462fac4073)) by Cody Olsen (81981+stipsan@users.noreply.github.com)

## [3.91.0](https://github.com/sanity-io/sanity/compare/v3.90.0...v3.91.0) (2025-06-03)

### Bug Fixes

- **deps:** update dependency @sanity/client to ^7.4.0 ([#9527](https://github.com/sanity-io/sanity/issues/9527)) ([1184899](https://github.com/sanity-io/sanity/commit/1184899e50bf559e0f47db0e94df942a7fa7be3a)) by renovate[bot] (29139614+renovate[bot]@users.noreply.github.com)
- **deps:** update dependency groq-js to ^1.17.0 ([#9507](https://github.com/sanity-io/sanity/issues/9507)) ([ceb86ec](https://github.com/sanity-io/sanity/commit/ceb86ecd0d98f5028f81d2909a92c94ad15e89c5)) by renovate[bot] (29139614+renovate[bot]@users.noreply.github.com)

### Reverts

- publish v3.91.0 ([#9546](https://github.com/sanity-io/sanity/issues/9546)) ([#9550](https://github.com/sanity-io/sanity/issues/9550)) ([d191e4c](https://github.com/sanity-io/sanity/commit/d191e4cdbccc68cda01f864c0290528df91d9571)) by Bjørge Næss (bjoerge@gmail.com)

# Changelog

## [3.86.1](https://github.com/sanity-io/sanity/compare/v3.86.0...v3.86.1) (2025-04-23)

### Bug Fixes

- **cli:** address comments from RUN-341 ([#9216](https://github.com/sanity-io/sanity/issues/9216)) ([58cfcae](https://github.com/sanity-io/sanity/commit/58cfcae3474cb7ffe5e34e22db3d10f5bf2b20fe))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/codegen bumped to 3.86.1
    - @sanity/util bumped to 3.86.1
  - devDependencies
    - @sanity/types bumped to 3.86.1

## [3.86.0](https://github.com/sanity-io/sanity/compare/cli-v3.85.1...cli-v3.86.0) (2025-04-22)

### Features

- **cli:** blueprints commands ([#9197](https://github.com/sanity-io/sanity/issues/9197)) ([e97fccb](https://github.com/sanity-io/sanity/commit/e97fccbde58692d48e538cf60e15e77e3f958a3a))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/codegen bumped to 3.86.0
    - @sanity/util bumped to 3.86.0
  - devDependencies
    - @sanity/types bumped to 3.86.0
