#!/bin/sh
# Runs the cold and warm matrix for each create-sanity version, then prints the summary table.
# Usage: ./run-all.sh [versions...]   (default: latest 6.0.77, the last release that wrapped @sanity/cli directly)
set -e
cd "$(dirname "$0")"
mkdir -p results
versions=${*:-latest 6.0.77}
for v in $versions; do
  node bench.mjs "$v" 5 cold "results/$v-cold.jsonl"
  node bench.mjs "$v" 5 warm "results/$v-warm.jsonl"
done
node analyze.mjs results/*.jsonl
