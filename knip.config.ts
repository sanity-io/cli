import {type KnipConfig} from 'knip'

const project = ['src/**/*.{js,jsx,ts,tsx}', '!**/docs/**']

const baseConfig = {
  // For now only care about cli package
  // Disabled: the changeset plugin can't resolve local file paths in the changelog config
  changesets: false,
  ignore: [
    // Loaded dynamically by @changesets/cli at version time
    '.changeset/changelog.mjs',
    // Generated test fixture copies (gitignored, populated during test runs)
    'packages/@sanity/cli-test/fixtures/**',
  ],
  // oxlint JS plugins are dependencies of `@repo/oxc-config`, but knip attributes them to each consuming config
  ignoreDependencies: [/^eslint-plugin-/, 'oxlint-plugin-eslint'],
  workspaces: {
    '.': {
      // Loaded by the Bundle Stats GitHub Action.
      entry: ['bundle-stats.config.mjs'],
    },
    'fixtures/*': {
      project: ['schemaTypes/**/*.{js,jsx,ts,tsx}'],
    },
    'fixtures/basic-app': {
      entry: ['./src/App.tsx'],
      project,
    },
    'fixtures/basic-functions': {
      entry: ['functions/**/*.{js,jsx,ts,tsx}'],
      // Used for CLI
      ignoreDependencies: ['sanity'],
    },
    'fixtures/basic-studio': {
      // Imported by the Studio config written by the schema resource discovery integration tests.
      ignoreDependencies: ['@sanity/blueprints'],
    },
    'fixtures/media-library': {
      // Config `src` files are referenced by string path in `sanity.cli.ts`, not
      // imported — list them so knip sees them as used.
      entry: ['src/**/*.{js,jsx,ts,tsx}'],
      project,
    },
    'fixtures/nextjs-app': {
      entry: ['app/**/*.{js,jsx,ts,tsx}'],
      project: ['app/**/*.{js,jsx,ts,tsx}'],
    },
    'fixtures/prebuilt-app': {
      entry: ['src/App.tsx'],
      project,
    },
    'fixtures/prebuilt-studio': {
      project: [],
    },
    'fixtures/worst-case-studio': {
      entry: ['src/defines.ts'],
      project,
    },
    'packages/@repo/coverage-delta': {
      project,
    },
    'packages/@repo/oxc-config': {
      // Loaded by name through the `import-x/resolver` setting
      ignoreDependencies: ['eslint-import-resolver-typescript'],
    },
    'packages/@repo/upload-docs': {
      project,
    },
    'packages/@sanity/cli': {
      entry: [
        // Commands
        'src/commands/**/*.ts',
        // Hooks
        'src/hooks/**/*.ts',
        // Worker files
        'src/**/*.worker.ts',
        'package.config.ts',
      ],
      // librsvg CLI, used by scripts/generate-logo-image.ts to rasterize the logo
      ignoreBinaries: ['rsvg-convert'],
      oclif: {
        config: ['oclif.config.js'],
      },
      project,
    },
    'packages/@sanity/cli-build': {
      entry: [
        // Worker files
        'src/**/*.worker.ts',
        'package.config.ts',
      ],
      project,
    },
    'packages/@sanity/cli-core': {
      entry: [
        // Worker files
        'src/**/*.worker.ts',
        'package.config.ts',
      ],
      project,
    },
    'packages/@sanity/cli-e2e': {
      entry: [],
      // @sanity/cli, @sanity/cli-build and create-sanity are resolved dynamically via require.resolve() in packCli.ts
      ignoreDependencies: ['@sanity/cli', '@sanity/cli-build', 'create-sanity'],
      project: ['helpers/**/*.{js,ts}', '__tests__/**/*.{js,ts}'],
    },
    'packages/@sanity/cli-evals': {
      entry: ['src/evals/**/*.eval.ts'],
    },
    'packages/@sanity/cli-test': {
      entry: ['package.config.ts'],
      project,
    },
    'packages/@sanity/workbench-cli': {
      entry: ['package.config.ts'],
      // System `ps` binary used to read process start times on Unix
      ignoreBinaries: ['ps'],
      // Imported by the generated render-contract module the harness tests execute,
      // not by any source file here.
      ignoreDependencies: ['react-dom'],
      project,
    },
    'packages/create-sanity': {
      // The init bundle in dist/ imports these instead of inlining its own copies
      ignoreDependencies: ['get-it', 'rxjs'],
    },
  },
} satisfies KnipConfig

export default baseConfig
