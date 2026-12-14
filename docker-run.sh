#!/usr/bin/env bash
# npm run baseline -- [MM-DD]      (no MM-DD: all 365 days)
# Optional env: INPUT_DIR (default ./input)
set -euo pipefail

input=$(cd "${INPUT_DIR:-input}" && pwd) # absolute path, and fails here if the folder doesn't exist
echo "Mounting $input"
mkdir -p baselines # create it ourselves, so Docker doesn't try to create (and chown) it
docker build --quiet --tag era5-baseline .

# An empty MONTH/DAY makes baseline.mjs build every day.
monthDay="${1:-}"
docker run --rm \
  --volume "$input:/input:ro" \
  --volume "$PWD/baselines:/out" \
  --env MONTH="${monthDay%-*}" --env DAY="${monthDay#*-}" \
  era5-baseline
