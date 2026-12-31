# Changelog

## 6.2.1

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.2.0...create-sanity-v6.2.1)

_2026-12-31_

### Bug Fixes

- **cli:** stop silent Classic fallback in Blueprints mode ([#2687](https://github.com/sanity-io/cli/pull/2687)) ([bc0d2ff](https://github.com/sanity-io/cli/commit/bc0d2ffc73db1a599168bd5a5eccdfd2b6d8ae6c))

## 6.2.0

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.1.1...create-sanity-v6.2.0)

_2026-12-22_

### Features

- Let init set up a Studio without an account. ([#2530](https://github.com/sanity-io/cli/pull/2530)) ([2a7e396](https://github.com/sanity-io/cli/commit/2a7e39640d1602d23233b90c4404a719271f0df3))
- **init:** support next.js scaffolding and agent setup for temporary projects ([#2558](https://github.com/sanity-io/cli/pull/2558)) ([c4a16e8](https://github.com/sanity-io/cli/commit/c4a16e8786eec5cc87cf2f66cba46155ecc47aae))

## 6.1.1

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.1.0...create-sanity-v6.1.1)

_2026-12-15_

### Bug Fixes

- **init:** start new projects on Sanity Studio v7 on every init path ([#2550](https://github.com/sanity-io/cli/pull/2550)) ([6b640ef](https://github.com/sanity-io/cli/commit/6b640efb905a3bc8feb41e6a6310b63c5caa84bd))

  Running init inside a Next.js app now installs `sanity` and `@sanity/vision` 7 instead of 5, and raises `react` and `react-dom` to 19.3.1, the version Studio v7 needs, when the app is on an older React 19. `next-sanity` now installs in the same step as `sanity`, so an app already on an older `next-sanity` is upgraded instead of failing, and the yarn install no longer fails, or loosens the app's existing ranges, while adding `next-sanity`'s peer dependencies. The `media-library-config` template starts on `sanity` 7. The Shopify and Page Builder templates now use plugin versions that support Studio v7, so installing them with npm no longer fails with a peer dependency conflict.

## 6.1.0

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.82...create-sanity-v6.1.0)

_2026-12-11_

### Features

- enable blueprints mode via an environment variable ([#2531](https://github.com/sanity-io/cli/pull/2531)) ([74827d4](https://github.com/sanity-io/cli/commit/74827d4dd79dcff6195f6136dbc380204a3932d8))

## 6.0.82

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.81...create-sanity-v6.0.82)

_2026-12-04_

### Bug Fixes

- **cli:** wire the hidden blueprints mode flags ([#2379](https://github.com/sanity-io/cli/pull/2379)) ([952258b](https://github.com/sanity-io/cli/commit/952258b48fbd72e818b040f1045bddac0303e2b2))

## 6.0.81

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.80...create-sanity-v6.0.81)

_2026-12-01_

### Bug Fixes

- **create-sanity:** record blueprint setup outcomes ([#2290](https://github.com/sanity-io/cli/pull/2290)) ([5054677](https://github.com/sanity-io/cli/commit/5054677020f4f711c9c0cbf9c0e5eb7a0afcb694))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-setup bumped to 0.1.2

## 6.0.80

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.79...create-sanity-v6.0.80)

_2026-11-27_

### Bug Fixes

- **deps:** update sanity-tooling ([#2293](https://github.com/sanity-io/cli/pull/2293)) ([75b6d98](https://github.com/sanity-io/cli/commit/75b6d987da919228a7a0913d60e0daee3f3c8fc0))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli-setup bumped to 0.1.1

## 6.0.79

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.78...create-sanity-v6.0.79)

_2026-11-25_

### Bug Fixes

- **create-sanity:** refresh npm metadata before installing the cli ([#2282](https://github.com/sanity-io/cli/pull/2282)) ([2110970](https://github.com/sanity-io/cli/commit/2110970bddfcb49674fefa7b0866dab67d603308))

## 6.0.78

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.77...create-sanity-v6.0.78)

_2026-11-24_

### Bug Fixes

- **create-sanity:** bundle blueprint runtime dependencies ([#2278](https://github.com/sanity-io/cli/pull/2278)) ([722d87a](https://github.com/sanity-io/cli/commit/722d87a31a8dfe56494f3bdc4a27084dadee1124))

## 6.0.77

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.76...create-sanity-v6.0.77)

_2026-11-24_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.35.0

## 6.0.76

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.75...create-sanity-v6.0.76)

_2026-11-24_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.34.0

## 6.0.75

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.74...create-sanity-v6.0.75)

_2026-11-20_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.33.0

## 6.0.74

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.73...create-sanity-v6.0.74)

_2026-11-20_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.32.1

## 6.0.73

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.72...create-sanity-v6.0.73)

_2026-11-19_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.32.0

## 6.0.72

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.71...create-sanity-v6.0.72)

_2026-11-17_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.31.0

## 6.0.71

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.70...create-sanity-v6.0.71)

_2026-11-17_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.30.0

## 6.0.70

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.69...create-sanity-v6.0.70)

_2026-11-13_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.29.0

## 6.0.69

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.68...create-sanity-v6.0.69)

_2026-11-10_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.28.2

## 6.0.68

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.67...create-sanity-v6.0.68)

_2026-11-10_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.28.1

## 6.0.67

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.66...create-sanity-v6.0.67)

_2026-11-06_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.28.0

## 6.0.66

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.65...create-sanity-v6.0.66)

_2026-10-30_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.27.0

## 6.0.65

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.64...create-sanity-v6.0.65)

_2026-10-30_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.26.0

## 6.0.64

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.63...create-sanity-v6.0.64)

_2026-10-27_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.25.0

## 6.0.63

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.62...create-sanity-v6.0.63)

_2026-10-26_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.24.0

## 6.0.62

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.61...create-sanity-v6.0.62)

_2026-10-23_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.23.0

## 6.0.61

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.60...create-sanity-v6.0.61)

_2026-10-22_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.22.1

## 6.0.60

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.59...create-sanity-v6.0.60)

_2026-10-21_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.22.0

## 6.0.59

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.58...create-sanity-v6.0.59)

_2026-10-19_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.21.0

## 6.0.58

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.57...create-sanity-v6.0.58)

_2026-10-18_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.20.0

## 6.0.57

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.56...create-sanity-v6.0.57)

_2026-10-17_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.19.0

## 6.0.56

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.55...create-sanity-v6.0.56)

_2026-10-16_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.18.0

## 6.0.55

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.54...create-sanity-v6.0.55)

_2026-10-15_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.17.1

## 6.0.54

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.53...create-sanity-v6.0.54)

_2026-10-15_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.17.0

## 6.0.53

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.52...create-sanity-v6.0.53)

_2026-10-08_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.16.0

## 6.0.52

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.51...create-sanity-v6.0.52)

_2026-10-08_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.15.0

## 6.0.51

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.50...create-sanity-v6.0.51)

_2026-10-05_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.14.0

## 6.0.50

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.49...create-sanity-v6.0.50)

_2026-10-02_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.13.1

## 6.0.49

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.48...create-sanity-v6.0.49)

_2026-09-24_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.13.0

## 6.0.48

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.47...create-sanity-v6.0.48)

_2026-09-18_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.12.0

## 6.0.47

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.46...create-sanity-v6.0.47)

_2026-09-11_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.11.0

## 6.0.46

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.45...create-sanity-v6.0.46)

_2026-09-10_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.10.0

## 6.0.45

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.44...create-sanity-v6.0.45)

_2026-09-03_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.9.1

## 6.0.44

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.43...create-sanity-v6.0.44)

_2026-09-03_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.9.0

## 6.0.43

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.42...create-sanity-v6.0.43)

_2026-09-03_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.8.0

## 6.0.42

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.41...create-sanity-v6.0.42)

_2026-09-01_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.7.0

## 6.0.41

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.40...create-sanity-v6.0.41)

_2026-09-01_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.6.0

## 6.0.40

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.39...create-sanity-v6.0.40)

_2026-08-27_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.5.0

## 6.0.39

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.38...create-sanity-v6.0.39)

_2026-08-27_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.4.2

## 6.0.38

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.37...create-sanity-v6.0.38)

_2026-08-26_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.4.1

## 6.0.37

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.36...create-sanity-v6.0.37)

_2026-08-26_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.4.0

## 6.0.36

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.35...create-sanity-v6.0.36)

_2026-08-24_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.3.0

## 6.0.35

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.34...create-sanity-v6.0.35)

_2026-08-20_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.2.1

## 6.0.34

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.33...create-sanity-v6.0.34)

_2026-08-20_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.2.0

## 6.0.33

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.32...create-sanity-v6.0.33)

_2026-08-19_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.1.0

## 6.0.32

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.31...create-sanity-v6.0.32)

_2026-08-18_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.0.3

## 6.0.31

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.30...create-sanity-v6.0.31)

_2026-08-18_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.0.2

## 6.0.30

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.29...create-sanity-v6.0.30)

_2026-08-17_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.0.1

## 6.0.29

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.28...create-sanity-v6.0.29)

_2026-08-14_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 8.0.0

## 6.0.28

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.27...create-sanity-v6.0.28)

_2026-08-04_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.18.0

## 6.0.27

[Compare changes](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.26...create-sanity-v6.0.27)

_2026-08-04_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.17.0

## [6.0.26](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.25...create-sanity-v6.0.26)

_2026-08-03_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.16.0

## [6.0.25](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.24...create-sanity-v6.0.25)

_2026-07-29_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.15.1

## [6.0.24](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.23...create-sanity-v6.0.24)

_2026-07-29_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.15.0

## [6.0.23](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.22...create-sanity-v6.0.23)

_2026-07-28_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.14.0

## [6.0.22](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.21...create-sanity-v6.0.22)

_2026-07-23_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.13.0

## [6.0.21](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.20...create-sanity-v6.0.21)

_2026-07-22_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.12.1

## [6.0.20](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.19...create-sanity-v6.0.20)

_2026-07-21_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.12.0

## [6.0.19](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.18...create-sanity-v6.0.19)

_2026-07-20_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.11.0

## [6.0.18](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.17...create-sanity-v6.0.18)

_2026-07-17_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.10.0

## [6.0.17](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.16...create-sanity-v6.0.17)

_2026-07-15_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.9.0

## [6.0.16](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.15...create-sanity-v6.0.16)

_2026-07-13_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.8.0

## [6.0.15](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.14...create-sanity-v6.0.15)

_2026-07-08_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.7.1

## [6.0.14](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.13...create-sanity-v6.0.14)

_2026-07-07_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.7.0

## [6.0.13](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.12...create-sanity-v6.0.13)

_2026-07-07_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.6.0

## [6.0.12](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.11...create-sanity-v6.0.12)

_2026-07-01_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.5.0

## [6.0.11](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.10...create-sanity-v6.0.11)

_2026-06-30_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.4.2

## [6.0.10](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.9...create-sanity-v6.0.10)

_2026-06-29_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.4.1

## [6.0.9](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.8...create-sanity-v6.0.9)

_2026-06-23_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.4.0

## [6.0.8](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.7...create-sanity-v6.0.8)

_2026-06-22_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.3.0

## [6.0.7](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.6...create-sanity-v6.0.7)

_2026-06-11_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.2.3

## [6.0.6](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.5...create-sanity-v6.0.6)

_2026-06-11_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.2.2

## [6.0.5](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.4...create-sanity-v6.0.5)

_2026-06-10_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.2.1

## [6.0.4](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.3...create-sanity-v6.0.4)

_2026-06-10_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.2.0

## [6.0.3](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.2...create-sanity-v6.0.3)

_2026-06-08_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.1.0

## [6.0.2](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.1...create-sanity-v6.0.2)

_2026-06-04_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.0.2

## [6.0.1](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.0...create-sanity-v6.0.1)

_2026-06-04_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.0.1

## [6.0.0](https://github.com/sanity-io/cli/compare/create-sanity-v5.2.22...create-sanity-v6.0.0)

_2026-06-04_

### ⚠ BREAKING CHANGES

- Upgrade to Vite v8, plugin-react to v6, vite-node to v6 ([#698](https://github.com/sanity-io/cli/pull/698)) ([8d77ae6](https://github.com/sanity-io/cli/commit/8d77ae6981f5b3986d19e928df28891f472baa03))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 7.0.0

## [5.2.22](https://github.com/sanity-io/cli/compare/create-sanity-v5.2.21...create-sanity-v5.2.22)

_2026-06-03_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 6.7.2

## [5.2.21](https://github.com/sanity-io/cli/compare/create-sanity-v5.2.20...create-sanity-v5.2.21)

_2026-06-02_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 6.7.1

## [5.2.20](https://github.com/sanity-io/cli/compare/create-sanity-v5.2.19...create-sanity-v5.2.20)

_2026-06-02_

### Bug Fixes

- **create-sanity:** use native import.meta.resolve to support yarn pnp ([#1063](https://github.com/sanity-io/cli/pull/1063)) ([fd83ce2](https://github.com/sanity-io/cli/commit/fd83ce2847bd97ad029e6284857b5f445799f805))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 6.7.0

## [5.2.19](https://github.com/sanity-io/cli/compare/create-sanity-v5.2.18...create-sanity-v5.2.19)

_2026-05-18_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 6.6.0

## [5.2.18](https://github.com/sanity-io/cli/compare/create-sanity-v5.2.17...create-sanity-v5.2.18)

_2026-05-13_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 6.5.3

## [5.2.17](https://github.com/sanity-io/cli/compare/create-sanity-v5.2.16...create-sanity-v5.2.17)

_2026-05-13_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 6.5.2

## [5.2.16](https://github.com/sanity-io/cli/compare/create-sanity-v5.2.15...create-sanity-v5.2.16)

_2026-05-07_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 6.5.1

## [5.2.15](https://github.com/sanity-io/cli/compare/create-sanity-v5.2.14...create-sanity-v5.2.15)

_2026-05-04_

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 6.5.0

## 5.2.14

### Patch Changes

- Updated dependencies [[`a812f96`](https://github.com/sanity-io/cli/commit/a812f96b6445453c3dda259be2719ff1590dddcc), [`1fa3954`](https://github.com/sanity-io/cli/commit/1fa3954c208eba569d821321240321960716051b), [`6045f96`](https://github.com/sanity-io/cli/commit/6045f960a610c0115def59631d7d04cb6fdeb1d2), [`696f8e0`](https://github.com/sanity-io/cli/commit/696f8e0ec18135187eaeb4b853ce0f33d086bca2), [`5701546`](https://github.com/sanity-io/cli/commit/570154675a4fa057177f4d915c2c56f1c5372878), [`ad287b6`](https://github.com/sanity-io/cli/commit/ad287b62a8e59380bf165634532238714b9bd8b7), [`c88caf7`](https://github.com/sanity-io/cli/commit/c88caf7a77dc633370ce15d6e539612e53baa5d5), [`10db76f`](https://github.com/sanity-io/cli/commit/10db76fa8864014ff9b3b8d678ef6818740973b3), [`80480af`](https://github.com/sanity-io/cli/commit/80480affbd0c40c093f7ffeb6add4a711b2dcff1)]:
  - @sanity/cli@6.4.0

## 5.2.13

### Patch Changes

- Updated dependencies [[`e4f2dd4`](https://github.com/sanity-io/cli/commit/e4f2dd4f30eb2a2714beafff5cd805025abc4146), [`6b1dfb4`](https://github.com/sanity-io/cli/commit/6b1dfb4d6c748ad2eeff088dbae879e1a0b0db2d), [`6b48e93`](https://github.com/sanity-io/cli/commit/6b48e93e249e85b117f1113d110aa3544264fb7a), [`5b86d79`](https://github.com/sanity-io/cli/commit/5b86d7983642faa8d03425880c20641453d052eb), [`ed09f43`](https://github.com/sanity-io/cli/commit/ed09f43cfa107c903c1693bf98a741d991ced61a), [`b181807`](https://github.com/sanity-io/cli/commit/b181807b18a202cd07bbf0a808fb3ce32b0a2d0b)]:
  - @sanity/cli@6.3.2

## 5.2.12

### Patch Changes

- Updated dependencies [[`0cf739e`](https://github.com/sanity-io/cli/commit/0cf739e78417e8034d8bdadaa6a4e263b18f606b), [`d8f5b74`](https://github.com/sanity-io/cli/commit/d8f5b741553370b2cd8b8e58581ff91509153ddb), [`06f62f8`](https://github.com/sanity-io/cli/commit/06f62f807d8d21cac3a5a248d3b97dee660df8fd)]:
  - @sanity/cli@6.3.1

## [5.2.11](https://github.com/sanity-io/cli/compare/create-sanity-v5.2.10...create-sanity-v5.2.11) (2026-03-30)

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 6.3.0

## [5.2.10](https://github.com/sanity-io/cli/compare/create-sanity-v5.2.9...create-sanity-v5.2.10) (2026-03-24)

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 6.2.1

## [5.2.9](https://github.com/sanity-io/cli/compare/create-sanity-v5.2.8...create-sanity-v5.2.9) (2026-03-19)

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 6.2.0

## [5.2.8](https://github.com/sanity-io/cli/compare/create-sanity-v5.2.7...create-sanity-v5.2.8) (2026-03-18)

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 6.1.8

## [5.2.7](https://github.com/sanity-io/cli/compare/create-sanity-v5.2.6...create-sanity-v5.2.7) (2026-03-16)

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 6.1.7

## [5.2.6](https://github.com/sanity-io/cli/compare/create-sanity-v5.2.5...create-sanity-v5.2.6) (2026-03-16)

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 6.1.6

## [5.2.5](https://github.com/sanity-io/cli/compare/create-sanity-v5.2.4...create-sanity-v5.2.5) (2026-03-14)

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 6.1.5

## [5.2.4](https://github.com/sanity-io/cli/compare/create-sanity-v5.2.3...create-sanity-v5.2.4) (2026-03-13)

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 6.1.4

## [5.2.3](https://github.com/sanity-io/cli/compare/create-sanity-v5.2.2...create-sanity-v5.2.3) (2026-03-13)

### Bug Fixes

- **create-sanity:** make path lookup more resistent ([#304](https://github.com/sanity-io/cli/issues/304)) ([d7fc042](https://github.com/sanity-io/cli/commit/d7fc042e47943cdf2c4669cb08a3fc966eb8602f))
- **create-sanity:** use latest @sanity/cli ([#634](https://github.com/sanity-io/cli/issues/634)) ([79e4a18](https://github.com/sanity-io/cli/commit/79e4a1827d33f04deaf0c3ea09d338abf5cbec7b))
- **deps:** update sanity-tooling ([#356](https://github.com/sanity-io/cli/issues/356)) ([651d330](https://github.com/sanity-io/cli/commit/651d330c473da4dcb838f772b2f5bd1eecb30e75))
- **deps:** update sanity-tooling ([#392](https://github.com/sanity-io/cli/issues/392)) ([d64d3d4](https://github.com/sanity-io/cli/commit/d64d3d4fd6507a8920158cb1f4822cae83607b6e))
- **deps:** update sanity-tooling ([#416](https://github.com/sanity-io/cli/issues/416)) ([66038c6](https://github.com/sanity-io/cli/commit/66038c64deeb9ce312bb37a39136371611a55882))
- **deps:** update sanity-tooling ([#424](https://github.com/sanity-io/cli/issues/424)) ([ca6c758](https://github.com/sanity-io/cli/commit/ca6c75817f4ec011dc38edc09b4fbff050d6e087))
- **deps:** update sanity-tooling ([#461](https://github.com/sanity-io/cli/issues/461)) ([3f92213](https://github.com/sanity-io/cli/commit/3f922132472231209f13d64faf1450499a74e77a))
- **deps:** update sanity-tooling ([#529](https://github.com/sanity-io/cli/issues/529)) ([8824146](https://github.com/sanity-io/cli/commit/8824146e0defe674822adfb4bd6023aeb1287d08))
- **deps:** update sanity-tooling ([#599](https://github.com/sanity-io/cli/issues/599)) ([d966ba5](https://github.com/sanity-io/cli/commit/d966ba59300b3888821bba5d122ba0501c437692))
- **deps:** update sanity-tooling to ^5.6.0 ([#324](https://github.com/sanity-io/cli/issues/324)) ([85d115e](https://github.com/sanity-io/cli/commit/85d115efc7e73d3a2a32dc56db23ab9422cc98cf))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 6.1.3

## [5.2.2](https://github.com/sanity-io/cli/compare/create-sanity-v5.2.1...create-sanity-v5.2.2) (2026-01-20)

### Bug Fixes

- **deps:** update sanity-tooling ([#311](https://github.com/sanity-io/cli/issues/311)) ([51476f4](https://github.com/sanity-io/cli/commit/51476f4f47a004b7dc5b2ce0f9cf3e2be1a13b40))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped from ^5.5.0 to ^6.0.0-alpha.7

## [5.2.1](https://github.com/sanity-io/cli/compare/create-sanity-v5.2.0...create-sanity-v5.2.1) (2026-01-17)

### Bug Fixes

- **create-sanity:** fixes cli bin path ([#302](https://github.com/sanity-io/cli/issues/302)) ([c145526](https://github.com/sanity-io/cli/commit/c145526c6f433a1a8882f2009653ef4c56cc0a9a))

## [5.2.0](https://github.com/sanity-io/cli/compare/create-sanity-v5.1.0...create-sanity-v5.2.0) (2026-01-16)

### Features

- **create-sanity:** spawn new `@sanity/cli` from `create-sanity` ([#50](https://github.com/sanity-io/cli/issues/50)) ([dfd1e35](https://github.com/sanity-io/cli/commit/dfd1e35f18f3cc330082c0211584ab3f61f58c6f))
- publish create-sanity package ([#235](https://github.com/sanity-io/cli/issues/235)) ([a9b98d4](https://github.com/sanity-io/cli/commit/a9b98d43771d0926fd5f069facb623ed24e3d510))

### Bug Fixes

- **cli:** align minimum node version in package with runtime check ([#30](https://github.com/sanity-io/cli/issues/30)) ([e64d763](https://github.com/sanity-io/cli/commit/e64d763c73d95b8c2e6d7bef11494b8db06a1322))
- **create-sanity:** set exit code from spawned process ([#51](https://github.com/sanity-io/cli/issues/51)) ([894a45b](https://github.com/sanity-io/cli/commit/894a45be9bfc91166a3c5386c0e6ae2e489cbe73))
- **deps:** update @sanity/cli package to ^5.4.0 ([#299](https://github.com/sanity-io/cli/issues/299)) ([b6b46f0](https://github.com/sanity-io/cli/commit/b6b46f09b1f9e737adb3f6f3c74b42653529d4dc))

## [6.0.0-alpha.2](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.0-alpha.1...create-sanity-v6.0.0-alpha.2) (2026-01-16)

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 6.0.0-alpha.6

## [6.0.0-alpha.1](https://github.com/sanity-io/cli/compare/create-sanity-v6.0.0-alpha.0...create-sanity-v6.0.0-alpha.1) (2026-01-09)

### Features

- **create-sanity:** spawn new `@sanity/cli` from `create-sanity` ([#50](https://github.com/sanity-io/cli/issues/50)) ([dfd1e35](https://github.com/sanity-io/cli/commit/dfd1e35f18f3cc330082c0211584ab3f61f58c6f))
- publish create-sanity package ([#235](https://github.com/sanity-io/cli/issues/235)) ([a9b98d4](https://github.com/sanity-io/cli/commit/a9b98d43771d0926fd5f069facb623ed24e3d510))

### Bug Fixes

- **cli:** align minimum node version in package with runtime check ([#30](https://github.com/sanity-io/cli/issues/30)) ([e64d763](https://github.com/sanity-io/cli/commit/e64d763c73d95b8c2e6d7bef11494b8db06a1322))
- **create-sanity:** set exit code from spawned process ([#51](https://github.com/sanity-io/cli/issues/51)) ([894a45b](https://github.com/sanity-io/cli/commit/894a45be9bfc91166a3c5386c0e6ae2e489cbe73))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - @sanity/cli bumped to 6.0.0-alpha.5
