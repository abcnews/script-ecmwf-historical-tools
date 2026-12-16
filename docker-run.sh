#!/usr/bin/env bash
# Runs one script in the GDAL + Node image, with the data folder mounted at /data.
# Only Docker is needed on the host.
#
# The arguments mirror the repo's folders, so a new script needs no change here:
#   ./docker-run.sh <folder> <script> [script arguments...]
#   ./docker-run.sh historical 1.split --year=1961
#   ./docker-run.sh historical 2.baseline 07-01
#   ./docker-run.sh model-bias model-bias-adjustment
#
# The script's extension is optional: .mjs runs with node, .py with python3.
# Optional env: DATA_DIR (default ./data)
set -euo pipefail
shopt -s nullglob

# ---- Usage ----

usage() {
  echo "Usage: ./docker-run.sh <folder> <script> [script arguments...]" >&2
  echo "Scripts:" >&2
  # Every script one folder down. lib/ holds shared helpers, not runnable steps.
  local scripts=(*/*.mjs */*.py)
  printf '  %s\n' "${scripts[@]}" | grep -v -E '^  (lib|data|node_modules)/' >&2 || true
  exit 1
}

folder="${1:-}"
script="${2:-}"
[[ -n "$folder" && -n "$script" ]] || usage
shift 2

# ---- Find the script and its interpreter ----

file=""
for candidate in "$folder/$script" "$folder/$script.mjs" "$folder/$script.py"; do
  [[ -f "$candidate" ]] && { file="$candidate"; break; }
done
[[ -n "$file" ]] || { echo "No script found at $folder/$script" >&2; usage; }

case "$file" in
  *.py) interpreter=python3 ;;
  *) interpreter=node ;;
esac

# ---- Build and run ----

data=$(cd "${DATA_DIR:-data}" && pwd) # absolute path, and fails here if the folder doesn't exist
docker build --quiet --tag scripts-ecmwf . >/dev/null

# Run as the host user (never root) so files written to data/ are owned by them.
# The image's WORKDIR is /app, which mirrors the repo, so the relative script path works as-is.
docker run --rm --user "$(id -u):$(id -g)" --volume "$data:/data" scripts-ecmwf "$interpreter" "$file" "$@"
