// model-bias/model-bias-adjustment.mjs
//
// Average difference between the ECMWF IFS forecasts and the ERA5 observations, per pixel.
// For each day from FIRST_DATE to LAST_DATE that has both a forecast and an observation:
//   difference = forecast - observation   (positive = the forecast was too warm)
// then averages the daily differences into <BIAS_DIR>/global.tiff.
//
// Both are the same ECMWF 0.25° grid (1440x721, -180..180), so they subtract pixel by pixel with no resampling.
//
// Run:  ./docker-run.sh model-bias model-bias-adjustment   (run historical/02.split.mjs first)
// Downloads with wget, so needs internet. Downloads and daily differences are kept and skipped on a re-run.

import { $, fs, os, path } from "zx";

// ---- Settings ----

/** Observations, as written by historical/02.split.mjs (env DAILY_DIR). */
const DAILY_DIR = process.env.DAILY_DIR ?? "/data/daily";

/** Where forecasts, daily differences and global.tiff go (env BIAS_DIR). */
const OUT_DIR = process.env.BIAS_DIR ?? "/data/model-bias-adjustment";

/** The forecasts we have. Days without an observation yet are skipped. */
const FIRST_DATE = "2026-10-15";
const LAST_DATE = "2026-12-22";

/** The forecasts are in Celsius and ERA5 is in Kelvin: add this to the forecast to match. */
const FORECAST_TO_KELVIN = 273.15;

const forecastUrl = (date) =>
  `https://abcnewsdata.sgp1.digitaloceanspaces.com/service-ecmwf-gridded-forecasts/ifs-t2m/${date}/global.tiff`;

const MS_PER_DAY = 86_400_000;

// ---- Main ----

$.verbose = true; // echo every command

await fs.ensureDir(`${OUT_DIR}/forecasts`);
await fs.ensureDir(`${OUT_DIR}/daily`);

/** Every date in the range, as YYYY-MM-DD. */
const dates = Array.from(
  { length: (Date.parse(LAST_DATE) - Date.parse(FIRST_DATE)) / MS_PER_DAY + 1 },
  (_, i) => new Date(Date.parse(FIRST_DATE) + i * MS_PER_DAY).toISOString().slice(0, 10),
);

const differenceFiles = [];

for (const date of dates) {
  const observationFile = `${DAILY_DIR}/${date.slice(0, 4)}/${date}.tif`;
  const forecastFile = `${OUT_DIR}/forecasts/${date}.tiff`;
  const differenceFile = `${OUT_DIR}/daily/difference-${date}.tif`;

  if (!(await fs.pathExists(observationFile))) {
    console.log(`${date}: no observation yet, skipping`);
    continue;
  }

  // 1. Download the forecast (to a temp name, so a failed download never looks finished)
  if (!(await fs.pathExists(forecastFile))) {
    const download = await $`wget -q -O ${forecastFile}.tmp ${forecastUrl(date)}`.nothrow();
    if (download.exitCode !== 0) {
      await fs.remove(`${forecastFile}.tmp`);
      console.log(`${date}: no forecast, skipping`);
      continue;
    }
    await fs.move(`${forecastFile}.tmp`, forecastFile);
  }

  differenceFiles.push(differenceFile);
  if (await fs.pathExists(differenceFile)) continue;

  // 2. forecast - observation.
  //    --no-check-srs: the ERA5 files carry no CRS and the forecast has GRIB's sphere CRS, but the grids are identical.
  await $`gdal raster calc --input forecast=${forecastFile} --input observed=${observationFile} --output ${differenceFile}.partial.tif --overwrite --no-check-srs --calc ${`forecast + ${FORECAST_TO_KELVIN} - observed`} --nodata nan --ot Float32 --co COMPRESS=ZSTD --co PREDICTOR=3`;
  await fs.move(`${differenceFile}.partial.tif`, differenceFile);
}

if (differenceFiles.length === 0) throw new Error(`No days with both a forecast and an observation`);

// 3. Average every daily difference (NaN ignored), at maximum ZSTD compression.
//    Always rebuilt, since more days are added as observations arrive.
const listFile = `${OUT_DIR}/global.inputs.txt`; // the exact files used, kept as a record
const stackFile = path.join(os.tmpdir(), "differences.vrt");
await fs.writeFile(listFile, differenceFiles.join("\n") + "\n");
await $`gdal raster stack --input ${"@" + listFile} --output ${stackFile} --overwrite`;
await $`gdal raster calc --input ${stackFile} --output ${OUT_DIR}/global.partial.tiff --overwrite --flatten --dialect builtin --calc mean --nodata nan --ot Float32 --co COMPRESS=ZSTD --co ZSTD_LEVEL=22 --co PREDICTOR=3`;
await fs.move(`${OUT_DIR}/global.partial.tiff`, `${OUT_DIR}/global.tiff`, { overwrite: true });

console.log(`Wrote ${OUT_DIR}/global.tiff: mean of ${differenceFiles.length} daily differences`);
