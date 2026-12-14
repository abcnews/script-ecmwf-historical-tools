#!/usr/bin/env bash
# Runs a step in the GDAL + Node image, with the data folder mounted at /data.
# Only Docker is needed on the host.
#   ./docker-run.sh split [--year=1961]
#   ./docker-run.sh baseline [MM-DD]      (runs split first, which skips years already done)
# Optional env: DATA_DIR (default ./data)
set -euo pipefail

data=$(cd "${DATA_DIR:-data}" && pwd) # absolute path, and fails here if the folder doesn't exist
docker build --quiet --tag era5-tools . >/dev/null

# Run as the host user (never root) so files written to data/ are owned by them.
run() { docker run --rm --user "$(id -u):$(id -g)" --volume "$data:/data" era5-tools "$@"; }

step="${1:-}"
shift || true
case "$step" in
  split) run split.mjs "$@" ;;
  baseline) run split.mjs && run baseline.mjs "$@" ;;
  *) echo "Usage: ./docker-run.sh split [--year=YYYY] | baseline [MM-DD]" >&2; exit 1 ;;
esac
