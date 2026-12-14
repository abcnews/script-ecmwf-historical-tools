// @ts-check
// Splits yearly ERA5 netCDF files into one GeoTIFF per day: <DAILY_DIR>/<year>/<date>.tif
// A .zip from the CDS (one .nc inside) is unzipped first.
//
// Every year:  node split.mjs
// One year:    node split.mjs --year=1961
// Normally run through `npm run split` (see docker-run.sh).

import { $, argv, fs, glob } from "zx";

// ---- Settings ----

/** Folder holding the yearly files, named ...<YYYY>.nc or ...<YYYY>.zip (env YEARLY_DIR). */
const YEARLY_DIR = process.env.YEARLY_DIR ?? "/data/yearly";

/** Folder the daily files are written to (env DAILY_DIR). */
const DAILY_DIR = process.env.DAILY_DIR ?? "/data/daily";

const VARIABLE_NAME = "t2m"; // netCDF variable to extract (2 m temperature, Kelvin)
const MAX_PARALLEL_JOBS = 8; // gdal_translate processes running at once

/** Glob for the year part of a filename: --year, or any 4 digits. */
const YEAR_GLOB = argv.year ? String(argv.year) : "[0-9][0-9][0-9][0-9]";

// ---- What we look for in `gdalinfo` output ----

// The time axis units line, e.g. "valid_time#units=days since 1961-01-01"
// Captures: [1] time unit ("days"), [2] epoch date ("1961-01-01")
const TIME_UNITS_PATTERN = /valid_time#units=(\w+) since (\d{4}-\d\d-\d\d)/;

// One line per band with that band's time coordinate, e.g. "NETCDF_DIM_valid_time=364"
// This is the real time value. The band number is only GDAL's 1-based position.
const BAND_TIME_PATTERN = /NETCDF_DIM_valid_time=(-?[\d.]+)/g;

// Milliseconds per time unit, to turn (epoch + value * unit) into a date
/** @type {Record<string, number>} */
const MS_PER_TIME_UNIT = {
  days: 86_400_000,
  hours: 3_600_000,
  minutes: 60_000,
  seconds: 1_000,
};
const MS_PER_DAY = MS_PER_TIME_UNIT.days;

// ---- Helpers ----

/**
 * The CDS delivers each year as a .zip holding one .nc. Extract it next to the zip,
 * unless that .nc already exists, so the split below only has to deal with .nc files.
 */
async function unzipYearlyFiles() {
  for (const zipPath of await glob(`${YEARLY_DIR}/*${YEAR_GLOB}.zip`)) {
    const ncPath = zipPath.replace(/\.zip$/, ".nc");
    if (await fs.pathExists(ncPath)) continue;

    const ncEntries = (await $`unzip -Z1 ${zipPath}`).stdout
      .split("\n")
      .filter((name) => name.endsWith(".nc"));
    if (ncEntries.length !== 1)
      throw new Error(`${zipPath}: expected one .nc inside, found ${ncEntries.length}`);

    // Temp name, then rename, so an interrupted unzip never looks finished
    console.log(`${zipPath}: unzipping ${ncEntries[0]}`);
    await $`unzip -p ${zipPath} ${ncEntries[0]} > ${ncPath}.tmp`;
    await fs.move(`${ncPath}.tmp`, ncPath);
  }
}

/**
 * Read the time axis from `gdalinfo` text: the unit, the epoch, and each band's raw time value.
 * @param {string} gdalInfoText
 * @param {string} yearlyFile used in error messages only
 */
function readTimeAxis(gdalInfoText, yearlyFile) {
  const unitsMatch = gdalInfoText.match(TIME_UNITS_PATTERN);
  if (!unitsMatch)
    throw new Error(`${yearlyFile}: no valid_time units line found`);

  const [, timeUnit, epochDate] = unitsMatch;
  const msPerUnit = MS_PER_TIME_UNIT[timeUnit];
  if (!msPerUnit)
    throw new Error(`${yearlyFile}: unhandled time unit "${timeUnit}"`);

  const bandTimeValues = [...gdalInfoText.matchAll(BAND_TIME_PATTERN)].map(
    (match) => Number(match[1]),
  );
  return { timeUnit, epochDate, msPerUnit, bandTimeValues };
}

/**
 * Write one band of the netCDF to a GeoTIFF. The caller decides whether it's needed.
 * @param {string} subdatasetName GDAL name, e.g. "NETCDF:era5-t2m-daymax-1961.nc:t2m"
 * @param {number} bandNumber 1-based band position (GDAL numbering)
 * @param {string} outputPath final .tif path
 */
async function extractDay(subdatasetName, bandNumber, outputPath) {
  // Write to a temp name, then rename, so an interrupted run never leaves a half-written .tif
  const tempPath = `${outputPath}.tmp`;
  await $`gdal_translate -q -of GTiff -b ${bandNumber} -co COMPRESS=DEFLATE -co PREDICTOR=3 ${subdatasetName} ${tempPath}`;
  await fs.move(tempPath, outputPath);
}

// ---- Main ----

$.verbose = false;

await unzipYearlyFiles();

for (const yearlyFile of await glob(`${YEARLY_DIR}/*${YEAR_GLOB}.nc`)) {
  const year = Number(yearlyFile.match(/(\d{4})\.nc$/)?.[1]);
  if (!year)
    throw new Error(`${yearlyFile}: can't find a year in the filename`);

  // 365 or 366 days in this calendar year
  const expectedDayCount =
    (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / MS_PER_DAY;

  // If every day already exists, skip the year without even opening the netCDF
  // (*.tif doesn't match leftover *.tif.tmp files from an interrupted run)
  const yearDir = `${DAILY_DIR}/${year}`;
  const existingDayCount = (await glob(`${yearDir}/*.tif`)).length;
  if (existingDayCount === expectedDayCount) {
    console.log(
      `${year}: all ${expectedDayCount} days already exist, skipping`,
    );
    continue;
  }

  const subdatasetName = `NETCDF:${yearlyFile}:${VARIABLE_NAME}`;
  const gdalInfoText = (await $`gdalinfo ${subdatasetName}`).stdout;

  // Work out the real calendar date of every band from the time axis
  const { timeUnit, epochDate, msPerUnit, bandTimeValues } = readTimeAxis(
    gdalInfoText,
    yearlyFile,
  );
  const epochMs = Date.parse(epochDate); // a date-only ISO string parses as UTC
  const bandDates = bandTimeValues.map((value) =>
    new Date(epochMs + value * msPerUnit).toISOString().slice(0, 10),
  );

  const bandCount = bandDates.length;
  const firstDate = bandDates[0];
  const lastDate = bandDates[bandCount - 1];
  console.log(
    `${year}: ${bandCount} bands | time units: ${timeUnit} since ${epochDate} | ` +
      `raw time ${bandTimeValues[0]}..${bandTimeValues[bandCount - 1]} | dates ${firstDate}..${lastDate}`,
  );

  // Sanity check: we expect exactly one band per day, Jan 1 to Dec 31 (365 or 366 bands)
  const isFullYear =
    bandCount === expectedDayCount &&
    firstDate === `${year}-01-01` &&
    lastDate === `${year}-12-31`;
  if (!isFullYear) {
    throw new Error(
      `${yearlyFile}: expected ${expectedDayCount} days ${year}-01-01..${year}-12-31`,
    );
  }

  await fs.ensureDir(yearDir);

  // Pair each day with its band, then keep only days whose output file doesn't exist yet
  const allDays = bandDates.map((date, index) => ({
    bandNumber: index + 1, // bands are numbered from 1
    outputPath: `${yearDir}/${date}.tif`,
  }));
  const alreadyExists = await Promise.all(
    allDays.map((day) => fs.pathExists(day.outputPath)),
  );
  const missingDays = allDays.filter((_, index) => !alreadyExists[index]);
  console.log(
    `${year}: ${bandCount - missingDays.length} already exist, ${missingDays.length} to extract`,
  );

  // Extract MAX_PARALLEL_JOBS missing days at a time
  for (
    let batchStart = 0;
    batchStart < missingDays.length;
    batchStart += MAX_PARALLEL_JOBS
  ) {
    const batch = missingDays.slice(batchStart, batchStart + MAX_PARALLEL_JOBS);
    await Promise.all(
      batch.map((day) =>
        extractDay(subdatasetName, day.bandNumber, day.outputPath),
      ),
    );
  }
}
