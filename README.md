# script-ecmwf-historical-tools

Tools for building daily max 2 m temperature baselines for 1961-1990 from ERA5 data.

- `split.mjs`: yearly ERA5 netCDF files → one GeoTIFF per day
- `baseline.mjs`: daily GeoTIFFs → one baseline per month/day, averaging 30 years x 31 days (the day +/- 15 days) = 930 rasters. 365 days, no Feb 29.

Each step skips outputs that already exist, so an interrupted run can be restarted. Delete an output to rebuild it.

## Requirements

Docker. The image provides GDAL >= 3.12, Node and unzip. Without Docker, run `node split.mjs` / `node baseline.mjs` directly with those installed, setting the folder env vars below.

## Data folders

- `data/yearly/`: put the yearly ERA5 files here, named `...<YYYY>.nc` or `...<YYYY>.zip` (a CDS zip with one `.nc` inside is unzipped first). Each must hold one band per day, Jan 1 to Dec 31.
- `data/daily/`: written by `split.mjs` as `<year>/<YYYY-MM-DD>.tif`. You can also put daily files here yourself and skip the split.
- `data/baselines/`: written by `baseline.mjs` as `baseline-MM-DD.tif`, plus `baseline-MM-DD.inputs.txt` listing the files used.

Years 1960 and 1991 are needed as well as 1961-1990, for the window around Jan 1 and Dec 31.

Set `DATA_DIR` to use another data folder.

## Usage

- `npm install`
- `npm run baseline` splits any new yearly files, then builds all 365 baselines
- `npm run baseline -- 07-01` splits any new yearly files, then builds one baseline
- `npm run split` only splits; `npm run split -- --year=1961` splits one year
