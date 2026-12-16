# scripts-ecmwf

Download and process ECMWF data. Everything runs in Docker: `./docker-run.sh <folder> <script> [arguments]`.

- Run `./docker-run.sh` with no arguments to list the scripts
- Re-run a script to continue after an interruption; finished files are skipped
- Delete a file and re-run to rebuild it
- `DATA_DIR=<path> ./docker-run.sh ...` uses another data folder (default `./data`, mounted at `/data`)

## Historical baselines

Needs the yearly ERA5 files in `data/yearly/`, one per year from 1960 to 1991, named `...<YYYY>.nc`.

| Command | Outcome |
| --- | --- |
| `./docker-run.sh historical 1.split` | `data/daily/<year>/<YYYY-MM-DD>.tif`: one max temperature GeoTIFF per day, every year |
| `./docker-run.sh historical 1.split --year=1961` | The same, for one year |
| `./docker-run.sh historical 2.baseline` | `data/baselines/baseline-MM-DD.tif`: 1961-1990 average for all 366 days of the year (+/- 15 days) |
| `./docker-run.sh historical 2.baseline 07-01` | The same, for one day |

Run `1.split` before `2.baseline`.

## Model bias adjustment

Needs the 2026 observations split into `data/daily/2026/` (run `historical 1.split` first).

| Command | Outcome |
| --- | --- |
| `./docker-run.sh model-bias model-bias-adjustment` | `data/model-bias-adjustment/global.tiff`: average `forecast - observation` for each pixel, in °C. Positive means the forecast was too warm, negative too cool |
