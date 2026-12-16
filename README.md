# scripts-ecmwf

Download and process ECMWF data. Everything runs in Docker: `./docker-run.sh <folder> <script> [arguments]`.

- Run `./docker-run.sh` with no arguments to list the scripts
- Re-run a script to continue after an interruption; finished files are skipped
- Delete a file and re-run to rebuild it
- `DATA_DIR=<path> ./docker-run.sh ...` uses another data folder (default `./data`, mounted at `/data`)
- Keys go in `.env` (copy `.env.example`), which is passed to the container
- `npm test` runs the tests (needs Node and `python3` on the host)

## Historical baselines

`01.fetch` needs `CDS_API_KEY` in `.env` and the dataset licence accepted on the [dataset's Download tab](https://cds.climate.copernicus.eu/datasets/derived-era5-single-levels-daily-statistics?tab=download). Each year can take hours in the CDS queue.

| Command | Outcome |
| --- | --- |
| `./docker-run.sh historical 01.fetch` | `data/yearly/era5-t2m-daymax-<YYYY>.nc`: ERA5 daily max temperature (AEST days) for 1960-1991 |
| `./docker-run.sh historical 01.fetch --year=1961` | The same, for one year (`--from=1970 --to=1975` for a range) |
| `./docker-run.sh historical 02.split` | `data/daily/<year>/<YYYY-MM-DD>.tif`: one max temperature GeoTIFF per day, every year |
| `./docker-run.sh historical 02.split --year=1961` | The same, for one year |
| `./docker-run.sh historical 03.baseline` | `data/baselines/baseline-MM-DD.tif`: 1961-1990 average for all 366 days of the year (+/- 15 days) |
| `./docker-run.sh historical 03.baseline 07-01` | The same, for one day |

Run them in order.

## Model bias adjustment

Needs the 2026 observations split into `data/daily/2026/` (run `historical 02.split` first).

| Command | Outcome |
| --- | --- |
| `./docker-run.sh model-bias model-bias-adjustment` | `data/model-bias-adjustment/global.tiff`: average `forecast - observation` for each pixel, in °C. Positive means the forecast was too warm, negative too cool |
