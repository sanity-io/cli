export default {
  platform: 'node',
  concurrency: 2,
  // v2 bundles bins without importing them: create-sanity starts init on import.
  // The Cold Start Benchmark workflow measures create-sanity startup separately.
  packages: [
    {
      root: 'packages/@sanity/cli',
      scenarios: {exports: {include: ['.']}},
    },
    {
      root: 'packages/@sanity/cli-core',
      scenarios: {exports: {include: ['.']}},
    },
    {
      // cli-build has no root export.
      root: 'packages/@sanity/cli-build',
      scenarios: {exports: {include: ['_internal/**']}},
    },
    {root: 'packages/create-sanity'},
  ],
}
