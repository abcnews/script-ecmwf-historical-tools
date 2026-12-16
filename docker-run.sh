#!/usr/bin/env bash
# Runs a step in the GDAL + Node image, with the data folder mounted at /data.
# Only Docker is needed on the host.
#   ./docker-run.sh split [--year=1961]
#   ./docker-run.sh baseline [MM-DD]      (runs split first, which skips years already done)
#   ./docker-run.sh bias                  (runs split first; downloads forecasts, so needs internet)
# Optional env: DATA_DIR (default ./data)
set -euo pipefail

data=$(cd "${DATA_DIR:-data}" && pwd) # absolute path, and fails here if the folder doesn't exist
docker build --quiet --tag era5-tools . >/dev/null

# Run as the host user (never root) so files written to data/ are owned by them.
run() { docker run --rm --user "$(id -u):$(id -g)" --volume "$data:/data" era5-tools "$@"; }

step="${1:-}"
shift || true
case "$step" in
  split) run 1.split.mjs "$@" ;;
  baseline) run 1.split.mjs && run 2.baseline.mjs "$@" ;;
  bias) run 1.split.mjs && run 3.model-bias-adjustment.mjs "$@" ;;
  *) echo "Usage: ./docker-run.sh split [--year=YYYY] | baseline [MM-DD] | bias" >&2; exit 1 ;;
esac
