#!/usr/bin/env bash
# Daily forecast run for the cron runner: download, process, anomaly, delete the GRIBs, upload data/forecast/.
set -euo pipefail
cd "$(dirname "$0")"

./docker-run.sh forecast 01.download
./docker-run.sh forecast 02.process
./docker-run.sh forecast 03.anomaly
./docker-run.sh forecast 04.cleanup
/home/abccronrunner/node-symlink /home/abccronrunner/s3-upload/index.js --src "$PWD/data/forecast" --dest service-ecmwf-gridded-forecasts
