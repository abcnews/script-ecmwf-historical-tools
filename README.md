# script-ecmwf-historical-baselines

Builds daily max 2 m temperature baselines for 1961-1990 from the ERA5 data fetched by `script-ecmwf-historical-fetch`.

- For each month/day, averages 30 years x 31 days (the day +/- 15 days) = 930 daily rasters
- Output: `baselines/baseline-MM-DD.tif`, plus `baseline-MM-DD.inputs.txt` listing the files used
- 365 days, no Feb 29
- Days with an existing output are skipped, so an interrupted run can be restarted. Delete an output to rebuild it.
- Requires Docker. GDAL >= 3.12 is provided by the Docker image.

## Input

Put the daily files in `input/`, laid out as `input/<year>/<YYYY-MM-DD>.tif`. Years 1960 and 1991 are needed for the window around Jan 1 and Dec 31.

To use another folder, set `INPUT_DIR`.

## Usage

- `npm run baseline` builds all 365 days
- `npm run baseline -- 07-01` builds one day
- `INPUT_DIR=<path> npm run baseline` reads from another folder
