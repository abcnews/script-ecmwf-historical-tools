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

## Other commands

- `./docker-run.sh baseline 07-01`: one day only
- `./docker-run.sh split`: split only
- `./docker-run.sh split --year=1961`: split one year only
- `DATA_DIR=<path> ./docker-run.sh baseline`: use another data folder
- To rebuild a file, delete it and re-run
