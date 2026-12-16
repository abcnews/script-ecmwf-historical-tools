# script-ecmwf-historical-tools

Builds daily max 2 m temperature baselines for 1961-1990 from ERA5 data. Everything runs in Docker.

## Steps

1. Install Docker.
2. Clone this repo and `cd` into it.
3. Put the yearly ERA5 files in `data/yearly/`, one per year from 1960 to 1991, named `...<YYYY>.nc`.
4. Run `./docker-run.sh baseline`.
5. Collect the results from `data/baselines/`: `baseline-MM-DD.tif` for each of the 366 days, including `02-29`.

Re-run step 4 to continue after an interruption. Finished files are skipped.

## How it works

1. Splits each year into one GeoTIFF per day: `data/daily/<year>/<YYYY-MM-DD>.tif`.
2. Averages each day of the year over 1961-1990, +/- 15 days (930 rasters), into `data/baselines/`.
3. Builds the Feb 29 baseline as the mean of the Feb 28 and Mar 1 baselines.

## Model bias adjustment

`./docker-run.sh bias` compares ECMWF IFS forecasts with the 2026 observations in `data/daily/2026/`.

1. Downloads the forecast for each day from 2026-10-15 to 2026-12-22 that has an observation, into `data/model-bias-adjustment/forecasts/`. Days with no forecast are skipped.
2. Writes `forecast - observation` for each day to `data/model-bias-adjustment/daily/difference-YYYY-MM-DD.tif`. Positive means the forecast was too warm.
3. Averages the daily differences into `data/model-bias-adjustment/global.tiff` (ZSTD level 22). `global.inputs.txt` lists the days used.

`global.tiff` is rebuilt on every run, so re-run it as new observations arrive.

## Other commands

- `./docker-run.sh baseline 07-01`: one day only
- `./docker-run.sh split`: split only
- `./docker-run.sh split --year=1961`: split one year only
- `DATA_DIR=<path> ./docker-run.sh baseline`: use another data folder
- To rebuild a file, delete it and re-run
