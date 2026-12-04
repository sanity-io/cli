#!/bin/sh
# Runs cold benchmarks inside a resource-limited Linux container (node:24), similar to an agent sandbox or CI runner.
# Usage: ./run-container.sh <label> <cpus> <memory> [runs]   e.g. ./run-container.sh sandbox-2cpu-4g 2 4g
# Set RUNTIME=container to use Apple's container CLI, which gives N+1 vCPUs for --cpus N; check the printed nproc.
set -e
cd "$(dirname "$0")"
mkdir -p results
"${RUNTIME:-docker}" run --rm --cpus "$2" --memory "$3" \
  -v "$PWD:/bench:ro" -v "$PWD/results:/results" docker.io/library/node:24 \
  sh -c "echo \"$1: nproc=\$(nproc) mem=\$(free -m | awk '/Mem/{print \$2}')MB node=\$(node -v) npm=\$(npm -v)\"; node /bench/bench.mjs latest ${4:-5} cold /results/$1.jsonl"
