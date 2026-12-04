# create-sanity baseline benchmark

Cold timing of unattended `npm create sanity` for a studio (`clean` template, npm), from the command starting until the project is initialized and its files are scaffolded. The studio's own `npm install` is skipped with `--no-install`. Packages come from the real npm registry; the Sanity API is a local fixture, so no real projects or accounts are touched.

The [Create Sanity Baseline](../../.github/workflows/create-sanity-baseline.yml) workflow runs this on `ubuntu-latest` and writes the table to the job summary. Re-run it from the PR's checks to get fresh numbers.

```sh
./run-all.sh                 # latest and 6.0.77, 5 cold + 5 warm runs each (~12 min)
./run-all.sh 6.0.82          # specific versions
node analyze.mjs results/*.jsonl

# Linux container with limited resources (agent sandbox / CI-like)
./run-container.sh sandbox-2cpu-4g 2 4g
./run-container.sh gha-4cpu-16g 4 16g
```

A `--require` hook in `NODE_OPTIONS` logs start, first output, and exit for every Node process (npm, the launcher, nested npm installs, the CLI, node-gyp), which splits each run into phases without changing product code. Tarball counts and sizes come from npm's cache index.

If `init` fails against the fixture after a CLI change, run `node bench.mjs latest 1 cold results/debug.jsonl --keep` and then `probe.mjs` against the kept CLI to see which request is missing from `fixture.mjs`.
