#!/usr/bin/env bash
# Runs one script in the GDAL + Node image, with the data folder mounted at /data.
#   bash docker-run.sh <script.mjs> [args]      (normally via `npm run split` / `npm run baseline`)
# Optional env: DATA_DIR (default ./data)
set -euo pipefail

data=$(cd "${DATA_DIR:-data}" && pwd) # absolute path, and fails here if the folder doesn't exist
docker build --quiet --tag era5-tools . >/dev/null
docker run --rm \
  --user "$(id -u):$(id -g)" \
  --volume "$data:/data" \
  era5-tools "$@"
